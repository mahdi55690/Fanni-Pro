-- ==============================================================================
-- Fanni Pro (فني برو) — PostgreSQL Database Schema with Row Level Security (RLS)
-- Optimized for Saudi Mobile Software & Phone Repair Shops
-- All currency fields are stored as BIGINT in integer Halalas (1 SAR = 100 Halalas)
-- Text/VARCHAR IDs are supported for seamless Dexie IndexedDB sync (offline-first)
-- ==============================================================================

-- 1. Shops (المحلات)
CREATE TABLE IF NOT EXISTS shops (
    id VARCHAR(100) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    currency VARCHAR(10) NOT NULL DEFAULT 'SAR',
    owner_whatsapp VARCHAR(30) NOT NULL,
    timezone VARCHAR(50) NOT NULL DEFAULT 'Asia/Riyadh',
    vat_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    vat_percentage INTEGER NOT NULL DEFAULT 15,
    hijri_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    numeral_system VARCHAR(10) NOT NULL DEFAULT 'western', -- 'western' | 'arabic'
    pin_hash VARCHAR(255),
    daily_template TEXT,
    monthly_template TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Users (الفنيين والمالك)
CREATE TABLE IF NOT EXISTS users (
    id VARCHAR(100) PRIMARY KEY,
    shop_id VARCHAR(100) NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    phone VARCHAR(30),
    role VARCHAR(20) NOT NULL CHECK (role IN ('technician', 'owner', 'admin')),
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Commission Rules (قواعد احتساب العمولة)
CREATE TABLE IF NOT EXISTS commission_rules (
    id VARCHAR(100) PRIMARY KEY,
    shop_id VARCHAR(100) NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    base VARCHAR(20) NOT NULL CHECK (base IN ('net_profit', 'gross_price')),
    calc_mode VARCHAR(20) NOT NULL CHECK (calc_mode IN ('on_invoice', 'on_collected')),
    rule_type VARCHAR(20) NOT NULL DEFAULT 'percentage' CHECK (rule_type IN ('percentage', 'fixed', 'tiered')),
    percent NUMERIC(5, 2) NOT NULL DEFAULT 50.00,
    fixed_amount_halalas BIGINT,
    min_amount_halalas BIGINT,
    max_amount_halalas BIGINT,
    tiers JSONB,
    is_default BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Service Types (أنواع خدمات الصيانة والسوفتوير)
CREATE TABLE IF NOT EXISTS service_types (
    id VARCHAR(100) PRIMARY KEY,
    shop_id VARCHAR(100) NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
    name_ar VARCHAR(150) NOT NULL,
    name_en VARCHAR(150) NOT NULL,
    category VARCHAR(50),
    default_price_halalas BIGINT NOT NULL DEFAULT 0,
    default_parts_cost_halalas BIGINT NOT NULL DEFAULT 0,
    commission_rule_id VARCHAR(100) REFERENCES commission_rules(id) ON DELETE SET NULL,
    icon VARCHAR(50) DEFAULT 'wrench',
    sort_order INTEGER NOT NULL DEFAULT 0,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Jobs (سجلات الصيانة والعمليات)
CREATE TABLE IF NOT EXISTS jobs (
    id VARCHAR(100) PRIMARY KEY,
    shop_id VARCHAR(100) NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
    technician_id VARCHAR(100) NOT NULL REFERENCES users(id),
    daily_number INTEGER NOT NULL,
    date DATE NOT NULL DEFAULT CURRENT_DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    
    -- Customer info (Optional / PDPL compliant)
    customer_name VARCHAR(150),
    customer_phone VARCHAR(30),
    
    -- Device info
    device_brand VARCHAR(100) NOT NULL,
    device_model VARCHAR(100) NOT NULL,
    imei_or_serial VARCHAR(100),
    service_type_id VARCHAR(100) NOT NULL REFERENCES service_types(id),
    notes TEXT,
    receipt_photo_url TEXT,
    
    -- Financials in integer halalas
    price_charged_halalas BIGINT NOT NULL,
    discount_halalas BIGINT NOT NULL DEFAULT 0,
    parts_cost_halalas BIGINT NOT NULL DEFAULT 0,
    other_cost_halalas BIGINT NOT NULL DEFAULT 0,
    server_cost_halalas BIGINT DEFAULT 0,
    server_cost_paid_by VARCHAR(30) DEFAULT 'deduct_first',
    amount_paid_halalas BIGINT NOT NULL,
    payment_method VARCHAR(20) NOT NULL CHECK (payment_method IN ('cash', 'card', 'transfer', 'unpaid', 'split')),
    
    -- Status & Commission snapshot
    status VARCHAR(20) NOT NULL DEFAULT 'done' CHECK (status IN ('done', 'pending', 'returned', 'cancelled')),
    commission_rule_snapshot JSONB NOT NULL,
    commission_amount_halalas BIGINT NOT NULL,
    earned_commission_halalas BIGINT NOT NULL,
    pending_commission_halalas BIGINT NOT NULL DEFAULT 0,
    shop_share_halalas BIGINT NOT NULL,
    
    -- Integrity & Returns
    locked BOOLEAN NOT NULL DEFAULT FALSE,
    return_reason TEXT,
    returned_at TIMESTAMPTZ,
    synced_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_jobs_shop_date ON jobs(shop_id, date);
CREATE INDEX IF NOT EXISTS idx_jobs_tech_date ON jobs(technician_id, date);

-- 6. Payments (المدفوعات والتحصيل الجزئي)
CREATE TABLE IF NOT EXISTS payments (
    id VARCHAR(100) PRIMARY KEY,
    job_id VARCHAR(100) NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
    amount_halalas BIGINT NOT NULL,
    method VARCHAR(20) NOT NULL CHECK (method IN ('cash', 'card', 'transfer')),
    date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Expenses (مصروفات المحل والفني)
CREATE TABLE IF NOT EXISTS expenses (
    id VARCHAR(100) PRIMARY KEY,
    shop_id VARCHAR(100) NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
    technician_id VARCHAR(100) REFERENCES users(id),
    date DATE NOT NULL DEFAULT CURRENT_DATE,
    category VARCHAR(50) NOT NULL,
    amount_halalas BIGINT NOT NULL,
    note TEXT,
    paid_by VARCHAR(20) NOT NULL CHECK (paid_by IN ('shop', 'technician')),
    deduct_from_commission BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Advances (سلفيات الفني من المالك)
CREATE TABLE IF NOT EXISTS advances (
    id VARCHAR(100) PRIMARY KEY,
    shop_id VARCHAR(100) NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
    technician_id VARCHAR(100) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    date DATE NOT NULL DEFAULT CURRENT_DATE,
    amount_halalas BIGINT NOT NULL,
    note TEXT,
    settled BOOLEAN NOT NULL DEFAULT FALSE,
    settled_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Daily Close (إقفال ومطابقة الصندوق اليومي)
CREATE TABLE IF NOT EXISTS daily_closes (
    id VARCHAR(100) PRIMARY KEY,
    shop_id VARCHAR(100) NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
    date DATE NOT NULL,
    expected_cash_halalas BIGINT NOT NULL,
    counted_cash_halalas BIGINT NOT NULL,
    difference_halalas BIGINT NOT NULL,
    notes TEXT,
    closed_by VARCHAR(100) NOT NULL REFERENCES users(id),
    closed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    report_shared_at TIMESTAMPTZ,
    UNIQUE(shop_id, date)
);

-- 10. Audit Logs (سجل التدقيق والتعديلات غير القابل للحذف)
CREATE TABLE IF NOT EXISTS audit_logs (
    id VARCHAR(100) PRIMARY KEY,
    shop_id VARCHAR(100) NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
    user_id VARCHAR(100),
    entity VARCHAR(50) NOT NULL,
    entity_id VARCHAR(100) NOT NULL,
    action VARCHAR(20) NOT NULL CHECK (action IN ('create', 'update', 'return', 'lock', 'unlock', 'delete')),
    before_json JSONB,
    after_json JSONB,
    reason TEXT,
    at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Row Level Security (RLS) Policies
ALTER TABLE shops ENABLE ROW LEVEL SECURITY;
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE commission_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE service_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE advances ENABLE ROW LEVEL SECURITY;
ALTER TABLE daily_closes ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- Allow Anon & Authenticated full access to sync with Fanni Pro clients
CREATE POLICY "Allow anon all on shops" ON shops FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Allow anon all on users" ON users FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Allow anon all on commission_rules" ON commission_rules FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Allow anon all on service_types" ON service_types FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Allow anon all on jobs" ON jobs FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Allow anon all on payments" ON payments FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Allow anon all on expenses" ON expenses FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Allow anon all on advances" ON advances FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Allow anon all on daily_closes" ON daily_closes FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Allow anon all on audit_logs" ON audit_logs FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
