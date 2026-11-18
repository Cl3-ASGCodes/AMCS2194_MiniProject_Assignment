SELECT table_name, GROUP_CONCAT(column_name ORDER BY ordinal_position) AS cols
FROM information_schema.columns
WHERE table_schema = DATABASE()
  AND table_name IN ('tags','taggings','notifications','audit_logs')
GROUP BY table_name;