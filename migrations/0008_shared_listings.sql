-- The shared listing bank: listings from the discovery process are kept once and reach every account.
CREATE TABLE "SharedListing" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "dedupeKey" TEXT NOT NULL,
    "origin" TEXT NOT NULL,
    "listing" TEXT NOT NULL,
    "lat" REAL,
    "lng" REAL,
    "geoStatus" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateIndex
CREATE UNIQUE INDEX "SharedListing_dedupeKey_key" ON "SharedListing"("dedupeKey");

-- An account's copy of a shared listing points to it; null = the student's own (pasted) listing.
ALTER TABLE "ListingLead" ADD COLUMN "sharedId" TEXT;

-- CreateIndex
CREATE INDEX "ListingLead_sharedId_idx" ON "ListingLead"("sharedId");
