-- Conversations and messages belong to one account. Until now they were unique per provider only,
-- so two accounts reading the same chat (or the same demo fixture) shared one conversation.
ALTER TABLE "Conversation" ADD COLUMN "userId" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Message" ADD COLUMN "userId" TEXT NOT NULL DEFAULT '';

-- A linked conversation belongs to the owner of its apartment card.
UPDATE "Conversation"
SET "userId" = (SELECT c."userId" FROM "Candidate" c WHERE c."id" = "Conversation"."candidateId")
WHERE "candidateId" IS NOT NULL
  AND EXISTS (SELECT 1 FROM "Candidate" c WHERE c."id" = "Conversation"."candidateId");

-- An unlinked one: the account whose connection approved that chat, otherwise the oldest connection of that provider.
UPDATE "Conversation"
SET "userId" = COALESCE(
  (SELECT k."userId" FROM "Connection" k JOIN "ChatAllowlist" a ON a."connectionId" = k."id"
   WHERE k."provider" = "Conversation"."provider" AND a."externalChatId" = "Conversation"."externalChatId"
   ORDER BY a."createdAt" LIMIT 1),
  (SELECT k."userId" FROM "Connection" k WHERE k."provider" = "Conversation"."provider" ORDER BY k."createdAt" LIMIT 1),
  '')
WHERE "userId" = '';

UPDATE "Message"
SET "userId" = (SELECT v."userId" FROM "Conversation" v WHERE v."id" = "Message"."conversationId");

DROP INDEX "Conversation_provider_externalChatId_key";
CREATE UNIQUE INDEX "Conversation_userId_provider_externalChatId_key" ON "Conversation"("userId", "provider", "externalChatId");
DROP INDEX "Message_provider_externalId_key";
CREATE UNIQUE INDEX "Message_userId_provider_externalId_key" ON "Message"("userId", "provider", "externalId");
