-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('SALESMAN', 'ADMIN', 'PRODUCTION', 'AUDITOR', 'OWNER');

-- CreateEnum
CREATE TYPE "CustomerType" AS ENUM ('RETAILER', 'DISTRIBUTOR');

-- CreateEnum
CREATE TYPE "ItemType" AS ENUM ('RAW_MATERIAL', 'PACKAGING', 'FINISHED_GOOD');

-- CreateEnum
CREATE TYPE "BaseUom" AS ENUM ('G', 'ML', 'PCS');

-- CreateEnum
CREATE TYPE "MovementType" AS ENUM ('OPENING_BALANCE', 'PURCHASE_RECEIPT', 'PROD_RM_ISSUE', 'PROD_PKG_ISSUE', 'PROD_PKG_WASTAGE', 'PROD_FG_OUTPUT', 'SALES_DISPATCH', 'SALES_RETURN', 'STOCK_ADJUSTMENT');

-- CreateEnum
CREATE TYPE "RunStatus" AS ENUM ('DRAFT', 'COMPLETED');

-- CreateEnum
CREATE TYPE "OrderStatus" AS ENUM ('SUBMITTED', 'APPROVED', 'REJECTED', 'INVOICED', 'DISPATCHED');

-- CreateEnum
CREATE TYPE "InvoiceDocType" AS ENUM ('TAX_INVOICE', 'CREDIT_NOTE');

-- CreateEnum
CREATE TYPE "InvoiceStatus" AS ENUM ('POSTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "PaymentMode" AS ENUM ('CASH', 'UPI', 'NEFT_RTGS', 'CHEQUE');

-- CreateTable
CREATE TABLE "users" (
    "id" BIGSERIAL NOT NULL,
    "full_name" VARCHAR(120) NOT NULL,
    "email" VARCHAR(150) NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role" "UserRole" NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" BIGSERIAL NOT NULL,
    "entity_table" VARCHAR(60) NOT NULL,
    "entity_id" BIGINT NOT NULL,
    "action" VARCHAR(30) NOT NULL,
    "old_data" JSONB,
    "new_data" JSONB,
    "changed_by" BIGINT NOT NULL,
    "changed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customers" (
    "id" BIGSERIAL NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "customer_type" "CustomerType" NOT NULL,
    "gstin" VARCHAR(15),
    "state_code" CHAR(2) NOT NULL,
    "state_name" VARCHAR(60) NOT NULL,
    "billing_address" TEXT NOT NULL,
    "assigned_salesman" BIGINT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "customers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "suppliers" (
    "id" BIGSERIAL NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "gstin" VARCHAR(15),
    "state_code" CHAR(2) NOT NULL,
    "phone" VARCHAR(20),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "suppliers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "recipes" (
    "id" BIGSERIAL NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "standard_batch_yield_g" DECIMAL(14,4) NOT NULL,
    "variance_tolerance_bps" INTEGER NOT NULL DEFAULT 300,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "recipes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "items" (
    "id" BIGSERIAL NOT NULL,
    "sku_code" VARCHAR(40) NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "item_type" "ItemType" NOT NULL,
    "base_uom" "BaseUom" NOT NULL,
    "display_uom" VARCHAR(15) NOT NULL,
    "uom_to_base_factor" DECIMAL(12,4) NOT NULL,
    "weighted_avg_cost_paise" DECIMAL(14,4) NOT NULL DEFAULT 0,
    "reorder_level_base" DECIMAL(14,4) NOT NULL DEFAULT 0,
    "recipe_id" BIGINT,
    "net_weight_g" DECIMAL(12,4),
    "selling_price_paise" BIGINT,
    "hsn_code" VARCHAR(10),
    "gst_rate_bps" INTEGER,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "recipe_lines" (
    "id" BIGSERIAL NOT NULL,
    "recipe_id" BIGINT NOT NULL,
    "raw_item_id" BIGINT NOT NULL,
    "std_qty_base" DECIMAL(14,4) NOT NULL,

    CONSTRAINT "recipe_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sku_packaging_lines" (
    "id" BIGSERIAL NOT NULL,
    "finished_item_id" BIGINT NOT NULL,
    "packaging_item_id" BIGINT NOT NULL,
    "qty_per_packet_base" DECIMAL(14,6) NOT NULL,

    CONSTRAINT "sku_packaging_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchases" (
    "id" BIGSERIAL NOT NULL,
    "purchase_number" VARCHAR(40) NOT NULL,
    "supplier_id" BIGINT,
    "purchase_date" DATE NOT NULL,
    "invoice_ref" VARCHAR(60),
    "total_taxable_paise" BIGINT NOT NULL,
    "total_gst_paise" BIGINT NOT NULL DEFAULT 0,
    "grand_total_paise" BIGINT NOT NULL,
    "created_by" BIGINT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "purchases_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchase_lines" (
    "id" BIGSERIAL NOT NULL,
    "purchase_id" BIGINT NOT NULL,
    "item_id" BIGINT NOT NULL,
    "qty_base" DECIMAL(14,4) NOT NULL,
    "unit_cost_paise" DECIMAL(14,4) NOT NULL,
    "line_total_paise" BIGINT NOT NULL,
    "batch_code" VARCHAR(50),
    "expiry_date" DATE,

    CONSTRAINT "purchase_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_ledger" (
    "id" BIGSERIAL NOT NULL,
    "item_id" BIGINT NOT NULL,
    "movement_type" "MovementType" NOT NULL,
    "qty_delta_base" DECIMAL(14,4) NOT NULL,
    "unit_cost_paise" DECIMAL(14,4) NOT NULL,
    "total_value_paise" BIGINT NOT NULL,
    "source_type" VARCHAR(30) NOT NULL,
    "source_id" BIGINT NOT NULL,
    "batch_code" VARCHAR(50),
    "expiry_date" DATE,
    "created_by" BIGINT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stock_ledger_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "production_runs" (
    "id" BIGSERIAL NOT NULL,
    "run_number" VARCHAR(40) NOT NULL,
    "finished_item_id" BIGINT NOT NULL,
    "run_date" DATE NOT NULL,
    "batch_multiplier" DECIMAL(10,4) NOT NULL,
    "expected_packets" INTEGER NOT NULL,
    "actual_good_packets" INTEGER NOT NULL,
    "yield_variance_bps" INTEGER NOT NULL,
    "yield_flagged" BOOLEAN NOT NULL DEFAULT false,
    "rm_cost_paise" BIGINT NOT NULL DEFAULT 0,
    "pkg_cost_paise" BIGINT NOT NULL DEFAULT 0,
    "overhead_cost_paise" BIGINT NOT NULL DEFAULT 0,
    "total_run_cost_paise" BIGINT NOT NULL DEFAULT 0,
    "cost_per_packet_paise" BIGINT NOT NULL DEFAULT 0,
    "status" "RunStatus" NOT NULL DEFAULT 'COMPLETED',
    "batch_code" VARCHAR(50),
    "expiry_date" DATE,
    "created_by" BIGINT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "production_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "production_consumptions" (
    "id" BIGSERIAL NOT NULL,
    "production_run_id" BIGINT NOT NULL,
    "item_id" BIGINT NOT NULL,
    "planned_qty_base" DECIMAL(14,4) NOT NULL,
    "actual_used_base" DECIMAL(14,4) NOT NULL,
    "wastage_qty_base" DECIMAL(14,4) NOT NULL DEFAULT 0,
    "variance_bps" INTEGER NOT NULL,
    "is_flagged" BOOLEAN NOT NULL DEFAULT false,
    "unit_cost_paise" DECIMAL(14,4) NOT NULL,
    "total_cost_paise" BIGINT NOT NULL,

    CONSTRAINT "production_consumptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "production_overheads" (
    "id" BIGSERIAL NOT NULL,
    "production_run_id" BIGINT NOT NULL,
    "overhead_type" VARCHAR(40) NOT NULL,
    "description" VARCHAR(150),
    "amount_paise" BIGINT NOT NULL,

    CONSTRAINT "production_overheads_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sales_orders" (
    "id" BIGSERIAL NOT NULL,
    "order_number" VARCHAR(40) NOT NULL,
    "client_order_uuid" UUID,
    "customer_id" BIGINT NOT NULL,
    "salesman_id" BIGINT NOT NULL,
    "order_date" DATE NOT NULL,
    "status" "OrderStatus" NOT NULL DEFAULT 'SUBMITTED',
    "rejection_reason" TEXT,
    "approved_by" BIGINT,
    "approved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sales_orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sales_order_lines" (
    "id" BIGSERIAL NOT NULL,
    "sales_order_id" BIGINT NOT NULL,
    "finished_item_id" BIGINT NOT NULL,
    "qty_packets" INTEGER NOT NULL,
    "unit_price_paise" BIGINT NOT NULL,

    CONSTRAINT "sales_order_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invoices" (
    "id" BIGSERIAL NOT NULL,
    "invoice_number" VARCHAR(40) NOT NULL,
    "financial_year" VARCHAR(10) NOT NULL,
    "document_type" "InvoiceDocType" NOT NULL DEFAULT 'TAX_INVOICE',
    "linked_invoice_id" BIGINT,
    "sales_order_id" BIGINT,
    "customer_id" BIGINT NOT NULL,
    "invoice_date" DATE NOT NULL,
    "factory_state_code" CHAR(2) NOT NULL DEFAULT '33',
    "place_of_supply_state_code" CHAR(2) NOT NULL,
    "is_interstate" BOOLEAN NOT NULL,
    "taxable_value_paise" BIGINT NOT NULL,
    "cgst_paise" BIGINT NOT NULL DEFAULT 0,
    "sgst_paise" BIGINT NOT NULL DEFAULT 0,
    "igst_paise" BIGINT NOT NULL DEFAULT 0,
    "grand_total_paise" BIGINT NOT NULL,
    "status" "InvoiceStatus" NOT NULL DEFAULT 'POSTED',
    "created_by" BIGINT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "invoices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invoice_lines" (
    "id" BIGSERIAL NOT NULL,
    "invoice_id" BIGINT NOT NULL,
    "finished_item_id" BIGINT NOT NULL,
    "hsn_code" VARCHAR(10) NOT NULL,
    "qty_packets" INTEGER NOT NULL,
    "unit_price_paise" BIGINT NOT NULL,
    "taxable_value_paise" BIGINT NOT NULL,
    "gst_rate_bps" INTEGER NOT NULL,
    "cgst_paise" BIGINT NOT NULL DEFAULT 0,
    "sgst_paise" BIGINT NOT NULL DEFAULT 0,
    "igst_paise" BIGINT NOT NULL DEFAULT 0,
    "line_total_paise" BIGINT NOT NULL,

    CONSTRAINT "invoice_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dispatches" (
    "id" BIGSERIAL NOT NULL,
    "dispatch_number" VARCHAR(40) NOT NULL,
    "invoice_id" BIGINT NOT NULL,
    "dispatch_date" DATE NOT NULL,
    "vehicle_number" VARCHAR(30),
    "dispatched_by" BIGINT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "dispatches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payments" (
    "id" BIGSERIAL NOT NULL,
    "receipt_number" VARCHAR(40) NOT NULL,
    "customer_id" BIGINT NOT NULL,
    "invoice_id" BIGINT,
    "payment_date" DATE NOT NULL,
    "amount_paise" BIGINT NOT NULL,
    "payment_mode" "PaymentMode" NOT NULL,
    "reference_note" VARCHAR(100),
    "recorded_by" BIGINT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "audit_logs_entity_table_entity_id_idx" ON "audit_logs"("entity_table", "entity_id");

-- CreateIndex
CREATE UNIQUE INDEX "items_sku_code_key" ON "items"("sku_code");

-- CreateIndex
CREATE UNIQUE INDEX "recipe_lines_recipe_id_raw_item_id_key" ON "recipe_lines"("recipe_id", "raw_item_id");

-- CreateIndex
CREATE UNIQUE INDEX "sku_packaging_lines_finished_item_id_packaging_item_id_key" ON "sku_packaging_lines"("finished_item_id", "packaging_item_id");

-- CreateIndex
CREATE UNIQUE INDEX "purchases_purchase_number_key" ON "purchases"("purchase_number");

-- CreateIndex
CREATE INDEX "stock_ledger_item_id_created_at_idx" ON "stock_ledger"("item_id", "created_at");

-- CreateIndex
CREATE INDEX "stock_ledger_source_type_source_id_idx" ON "stock_ledger"("source_type", "source_id");

-- CreateIndex
CREATE UNIQUE INDEX "production_runs_run_number_key" ON "production_runs"("run_number");

-- CreateIndex
CREATE UNIQUE INDEX "sales_orders_order_number_key" ON "sales_orders"("order_number");

-- CreateIndex
CREATE UNIQUE INDEX "sales_orders_client_order_uuid_key" ON "sales_orders"("client_order_uuid");

-- CreateIndex
CREATE UNIQUE INDEX "invoices_invoice_number_key" ON "invoices"("invoice_number");

-- CreateIndex
CREATE UNIQUE INDEX "dispatches_dispatch_number_key" ON "dispatches"("dispatch_number");

-- CreateIndex
CREATE UNIQUE INDEX "payments_receipt_number_key" ON "payments"("receipt_number");

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_changed_by_fkey" FOREIGN KEY ("changed_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customers" ADD CONSTRAINT "customers_assigned_salesman_fkey" FOREIGN KEY ("assigned_salesman") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "items" ADD CONSTRAINT "items_recipe_id_fkey" FOREIGN KEY ("recipe_id") REFERENCES "recipes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recipe_lines" ADD CONSTRAINT "recipe_lines_recipe_id_fkey" FOREIGN KEY ("recipe_id") REFERENCES "recipes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recipe_lines" ADD CONSTRAINT "recipe_lines_raw_item_id_fkey" FOREIGN KEY ("raw_item_id") REFERENCES "items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sku_packaging_lines" ADD CONSTRAINT "sku_packaging_lines_finished_item_id_fkey" FOREIGN KEY ("finished_item_id") REFERENCES "items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sku_packaging_lines" ADD CONSTRAINT "sku_packaging_lines_packaging_item_id_fkey" FOREIGN KEY ("packaging_item_id") REFERENCES "items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchases" ADD CONSTRAINT "purchases_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchases" ADD CONSTRAINT "purchases_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_lines" ADD CONSTRAINT "purchase_lines_purchase_id_fkey" FOREIGN KEY ("purchase_id") REFERENCES "purchases"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_lines" ADD CONSTRAINT "purchase_lines_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_ledger" ADD CONSTRAINT "stock_ledger_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_ledger" ADD CONSTRAINT "stock_ledger_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "production_runs" ADD CONSTRAINT "production_runs_finished_item_id_fkey" FOREIGN KEY ("finished_item_id") REFERENCES "items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "production_runs" ADD CONSTRAINT "production_runs_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "production_consumptions" ADD CONSTRAINT "production_consumptions_production_run_id_fkey" FOREIGN KEY ("production_run_id") REFERENCES "production_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "production_consumptions" ADD CONSTRAINT "production_consumptions_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "production_overheads" ADD CONSTRAINT "production_overheads_production_run_id_fkey" FOREIGN KEY ("production_run_id") REFERENCES "production_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sales_orders" ADD CONSTRAINT "sales_orders_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sales_orders" ADD CONSTRAINT "sales_orders_salesman_id_fkey" FOREIGN KEY ("salesman_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sales_orders" ADD CONSTRAINT "sales_orders_approved_by_fkey" FOREIGN KEY ("approved_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sales_order_lines" ADD CONSTRAINT "sales_order_lines_sales_order_id_fkey" FOREIGN KEY ("sales_order_id") REFERENCES "sales_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sales_order_lines" ADD CONSTRAINT "sales_order_lines_finished_item_id_fkey" FOREIGN KEY ("finished_item_id") REFERENCES "items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_linked_invoice_id_fkey" FOREIGN KEY ("linked_invoice_id") REFERENCES "invoices"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_sales_order_id_fkey" FOREIGN KEY ("sales_order_id") REFERENCES "sales_orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_lines" ADD CONSTRAINT "invoice_lines_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_lines" ADD CONSTRAINT "invoice_lines_finished_item_id_fkey" FOREIGN KEY ("finished_item_id") REFERENCES "items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dispatches" ADD CONSTRAINT "dispatches_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dispatches" ADD CONSTRAINT "dispatches_dispatched_by_fkey" FOREIGN KEY ("dispatched_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_recorded_by_fkey" FOREIGN KEY ("recorded_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
