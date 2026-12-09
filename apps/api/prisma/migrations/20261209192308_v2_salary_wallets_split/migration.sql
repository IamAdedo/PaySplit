-- CreateTable
CREATE TABLE "salary_accounts" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "provider" TEXT NOT NULL,
    "provider_account_id" TEXT,
    "account_number_enc" TEXT,
    "account_name" TEXT,
    "bank_name" TEXT,
    "status" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "salary_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wallets" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "target_kobo" BIGINT,
    "description" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "wallets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "beneficiaries" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "bank_code" TEXT NOT NULL,
    "bank_name" TEXT,
    "account_number_enc" TEXT NOT NULL,
    "account_number_hash" TEXT NOT NULL,
    "accountName" TEXT NOT NULL,
    "narration" TEXT,
    "provider_recipient_code" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "beneficiaries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "split_rules" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "wallet_id" UUID,
    "beneficiary_id" UUID,
    "kind" TEXT NOT NULL,
    "value" BIGINT NOT NULL,
    "priority" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "split_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "split_executions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "cycle_id" UUID,
    "trigger" TEXT NOT NULL,
    "salary_kobo" BIGINT NOT NULL,
    "available_kobo" BIGINT NOT NULL,
    "total_allocated_kobo" BIGINT NOT NULL,
    "remainder_kobo" BIGINT NOT NULL,
    "status" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "split_executions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "split_execution_lines" (
    "id" UUID NOT NULL,
    "execution_id" UUID NOT NULL,
    "rule_id" UUID,
    "wallet_id" UUID,
    "beneficiary_id" UUID,
    "requested_kobo" BIGINT NOT NULL,
    "allocated_kobo" BIGINT NOT NULL,
    "available_kobo" BIGINT NOT NULL,
    "status" TEXT NOT NULL,
    "transfer_reference" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "split_execution_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wallet_movements" (
    "id" UUID NOT NULL,
    "wallet_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "amount_kobo" BIGINT NOT NULL,
    "direction" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "provider_ref" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "wallet_movements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_salary_payins" (
    "id" UUID NOT NULL,
    "admin_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "amount_kobo" BIGINT NOT NULL,
    "reference" TEXT NOT NULL,
    "provider_ref" TEXT,
    "status" TEXT NOT NULL,
    "execution_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "admin_salary_payins_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "salary_accounts_user_id_key" ON "salary_accounts"("user_id");

-- CreateIndex
CREATE INDEX "wallets_user_id_idx" ON "wallets"("user_id");

-- CreateIndex
CREATE INDEX "beneficiaries_user_id_idx" ON "beneficiaries"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "beneficiaries_user_id_bank_code_account_number_hash_key" ON "beneficiaries"("user_id", "bank_code", "account_number_hash");

-- CreateIndex
CREATE UNIQUE INDEX "split_rules_wallet_id_key" ON "split_rules"("wallet_id");

-- CreateIndex
CREATE UNIQUE INDEX "split_rules_beneficiary_id_key" ON "split_rules"("beneficiary_id");

-- CreateIndex
CREATE INDEX "split_rules_user_id_status_idx" ON "split_rules"("user_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "split_executions_cycle_id_key" ON "split_executions"("cycle_id");

-- CreateIndex
CREATE INDEX "split_executions_user_id_created_at_idx" ON "split_executions"("user_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "split_execution_lines_transfer_reference_key" ON "split_execution_lines"("transfer_reference");

-- CreateIndex
CREATE INDEX "split_execution_lines_execution_id_idx" ON "split_execution_lines"("execution_id");

-- CreateIndex
CREATE UNIQUE INDEX "wallet_movements_reference_key" ON "wallet_movements"("reference");

-- CreateIndex
CREATE UNIQUE INDEX "admin_salary_payins_reference_key" ON "admin_salary_payins"("reference");

-- CreateIndex
CREATE UNIQUE INDEX "admin_salary_payins_execution_id_key" ON "admin_salary_payins"("execution_id");

-- AddForeignKey
ALTER TABLE "salary_accounts" ADD CONSTRAINT "salary_accounts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wallets" ADD CONSTRAINT "wallets_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "beneficiaries" ADD CONSTRAINT "beneficiaries_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "split_rules" ADD CONSTRAINT "split_rules_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "split_rules" ADD CONSTRAINT "split_rules_wallet_id_fkey" FOREIGN KEY ("wallet_id") REFERENCES "wallets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "split_rules" ADD CONSTRAINT "split_rules_beneficiary_id_fkey" FOREIGN KEY ("beneficiary_id") REFERENCES "beneficiaries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "split_executions" ADD CONSTRAINT "split_executions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "split_executions" ADD CONSTRAINT "split_executions_cycle_id_fkey" FOREIGN KEY ("cycle_id") REFERENCES "cycles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "split_execution_lines" ADD CONSTRAINT "split_execution_lines_execution_id_fkey" FOREIGN KEY ("execution_id") REFERENCES "split_executions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "split_execution_lines" ADD CONSTRAINT "split_execution_lines_rule_id_fkey" FOREIGN KEY ("rule_id") REFERENCES "split_rules"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "split_execution_lines" ADD CONSTRAINT "split_execution_lines_wallet_id_fkey" FOREIGN KEY ("wallet_id") REFERENCES "wallets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "split_execution_lines" ADD CONSTRAINT "split_execution_lines_beneficiary_id_fkey" FOREIGN KEY ("beneficiary_id") REFERENCES "beneficiaries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wallet_movements" ADD CONSTRAINT "wallet_movements_wallet_id_fkey" FOREIGN KEY ("wallet_id") REFERENCES "wallets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wallet_movements" ADD CONSTRAINT "wallet_movements_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_salary_payins" ADD CONSTRAINT "admin_salary_payins_admin_id_fkey" FOREIGN KEY ("admin_id") REFERENCES "admin_users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_salary_payins" ADD CONSTRAINT "admin_salary_payins_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_salary_payins" ADD CONSTRAINT "admin_salary_payins_execution_id_fkey" FOREIGN KEY ("execution_id") REFERENCES "split_executions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
