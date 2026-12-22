-- The Mac agent reports every five minutes, and each report was stored as a run even when it carried no
-- messages. Those rows (about 98% of the table) pushed the real runs out of the run log on the Settings page.
-- Empty reports are no longer recorded; this removes the ones already stored.
-- Kept: runs that never finished (endedAt is null, the trace of a crash), runs with messages, skips or
-- failures, and empty reports on which a rule acted (their log has more than the start and fetch entries).
DELETE FROM "IngestionRun"
WHERE "trigger" = 'push'
  AND "endedAt" IS NOT NULL
  AND "inputCount" = 0 AND "outputCount" = 0 AND "skippedCount" = 0
  AND ("failures" IS NULL OR "failures" = '[]')
  AND ("log" IS NULL OR "log" NOT LIKE '%"step":"auto-apply"%');
