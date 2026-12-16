-- CreateIndex
CREATE INDEX "AuditLog_action_entityLabel_createdAt_idx" ON "AuditLog"("action", "entityLabel", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_action_ipAddress_createdAt_idx" ON "AuditLog"("action", "ipAddress", "createdAt");

