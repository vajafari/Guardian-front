-- Removes the test data that UI checks leave in the dev database: every row whose text starts with "PW"
-- (check users `pw_*`, groups "PW …", "PW Fin …" finance data, "PW …" buildings / persons / elevators ...) together
-- with everything that hangs on it, following the foreign keys. Rows without a "PW" mark are never touched, so
-- data the user asked for (the `sample_*` users and groups, the seeded complex) stays.
--
--   dry run (counts only, rolled back):  sqlcmd -S . -U sa -P <pw> -d Guardian -C -I -v DoDelete=0 -i tools/ui-check/cleanup-pw-data.sql
--   delete:                              sqlcmd -S . -U sa -P <pw> -d Guardian -C -I -v DoDelete=1 -i tools/ui-check/cleanup-pw-data.sql
--
-- `-I` (QUOTED_IDENTIFIER ON) is required. SQL Server 2022 RTM cannot plan a DELETE on core.Person while the 20 foreign
-- keys that point at it are enabled (error 8624), so the script switches them off first and re-validates them at the end.
-- Finance documents are posted (no delete in the app), so this is the only way to remove them.
-- Afterwards delete the uploaded test images that no row refers to (the backend's Attachments folder and its Temp folder,
-- `AttachmentsFolderPath` in Guardian.Api/appsettings.Development.json, e.g. C:\PadisFiles).
--
-- Add a root line below when a check script starts to create a new kind of "PW …" record.
SET NOCOUNT ON;
SET XACT_ABORT OFF;
IF OBJECT_ID('tempdb..#plan') IS NOT NULL DROP TABLE #plan;
CREATE TABLE #plan (seq int IDENTITY, lvl int, tbl sysname, cnt int);
GO
IF OBJECT_ID('tempdb..#del') IS NOT NULL DROP PROCEDURE #del;
GO
CREATE PROCEDURE #del @tbl nvarchar(300), @ids sysname, @exec bit, @lvl int
AS
BEGIN
  SET NOCOUNT ON;
  IF @lvl > 14 BEGIN RAISERROR('depth exceeded at %s', 16, 1, @tbl); RETURN; END
  DECLARE @sql nvarchar(max), @cnt int, @pk sysname;
  SET @sql = N'SELECT @c = COUNT(*) FROM ' + @ids;
  EXEC sp_executesql @sql, N'@c int OUTPUT', @c = @cnt OUTPUT;
  IF @cnt = 0 RETURN;
  SELECT @pk = c.name FROM sys.indexes i JOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id
    JOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id
    WHERE i.is_primary_key = 1 AND i.object_id = OBJECT_ID(@tbl);

  DECLARE kids CURSOR LOCAL FAST_FORWARD FOR
    SELECT QUOTENAME(OBJECT_SCHEMA_NAME(fk.parent_object_id)) + N'.' + QUOTENAME(OBJECT_NAME(fk.parent_object_id)),
           QUOTENAME(pc.name), fk.parent_object_id
    FROM sys.foreign_keys fk
    JOIN sys.foreign_key_columns fkc ON fkc.constraint_object_id = fk.object_id
    JOIN sys.columns pc ON pc.object_id = fkc.parent_object_id AND pc.column_id = fkc.parent_column_id
    WHERE fk.referenced_object_id = OBJECT_ID(@tbl);
  DECLARE @ctbl nvarchar(300), @ccol nvarchar(200), @cobj int, @cpk sysname, @next sysname, @nl int, @self bit;
  OPEN kids;
  FETCH NEXT FROM kids INTO @ctbl, @ccol, @cobj;
  WHILE @@FETCH_STATUS = 0
  BEGIN
    SELECT @cpk = c.name FROM sys.indexes i JOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id
      JOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id
      WHERE i.is_primary_key = 1 AND i.object_id = @cobj;
    SET @nl = @lvl + 1;
    SET @next = N'##d_' + CAST(@nl AS nvarchar(10));
    SET @self = CASE WHEN @cobj = OBJECT_ID(@tbl) THEN 1 ELSE 0 END;
    SET @sql = N'IF OBJECT_ID(''tempdb..' + @next + N''') IS NOT NULL DROP TABLE ' + @next + N'; '
      + N'SELECT ' + QUOTENAME(@cpk) + N' AS Id INTO ' + @next + N' FROM ' + @ctbl + N' WHERE ' + @ccol
      + N' IN (SELECT Id FROM ' + @ids + N')'
      + CASE WHEN @self = 1 THEN N' AND ' + QUOTENAME(@cpk) + N' NOT IN (SELECT Id FROM ' + @ids + N')' ELSE N'' END;
    EXEC sp_executesql @sql;
    EXEC #del @ctbl, @next, @exec, @nl;
    SET @sql = N'IF OBJECT_ID(''tempdb..' + @next + N''') IS NOT NULL DROP TABLE ' + @next;
    EXEC sp_executesql @sql;
    FETCH NEXT FROM kids INTO @ctbl, @ccol, @cobj;
  END
  CLOSE kids; DEALLOCATE kids;

  INSERT #plan (lvl, tbl, cnt) VALUES (@lvl, @tbl, @cnt);
  IF @exec = 1
  BEGIN
    PRINT N'delete ' + @tbl + N' rows=' + CAST(@cnt AS nvarchar(20));
    SET @sql = N'DELETE FROM ' + @tbl + N' WHERE ' + QUOTENAME(@pk) + N' IN (SELECT Id FROM ' + @ids + N')';
    EXEC sp_executesql @sql;
  END
END
GO
CREATE PROCEDURE #root @tbl nvarchar(300), @where nvarchar(max), @exec bit
AS
BEGIN
  SET NOCOUNT ON;
  DECLARE @sql nvarchar(max);
  IF OBJECT_ID('tempdb..##d_0') IS NOT NULL DROP TABLE ##d_0;
  SET @sql = N'SELECT [Id] INTO ##d_0 FROM ' + @tbl + N' WHERE ' + @where;
  EXEC sp_executesql @sql;
  EXEC #del @tbl, N'##d_0', @exec, 0;
  DROP TABLE ##d_0;
END
GO
DECLARE @dis nvarchar(max) = N'';
SELECT @dis += N'ALTER TABLE ' + QUOTENAME(OBJECT_SCHEMA_NAME(fk.parent_object_id)) + N'.' + QUOTENAME(OBJECT_NAME(fk.parent_object_id)) + N' NOCHECK CONSTRAINT ' + QUOTENAME(fk.name) + N';'
FROM sys.foreign_keys fk WHERE fk.referenced_object_id = OBJECT_ID('core.Person');
EXEC (@dis);
PRINT 'Person FKs switched off (SQL Server cannot plan a DELETE on core.Person with them)';
GO
DECLARE @exec bit = $(DoDelete);
BEGIN TRY
BEGIN TRAN;
-- roots: every row whose text value starts with PW (found by the scan)
EXEC #root N'[core].[UserGroup]', N'[Title] LIKE N''PW%''', @exec;
EXEC #root N'[core].[Users]', N'[Username] LIKE N''PW%''', @exec;
EXEC #root N'[core].[UserLoginHistory]', N'[InputUsername] LIKE N''PW%''', @exec;
EXEC #root N'[core].[Person]', N'[FirstName] LIKE N''PW%'' OR [LastName] LIKE N''PW%''', @exec;
EXEC #root N'[core].[Attendance]', N'[AttendanceUniqueId] LIKE N''PW%''', @exec;
EXEC #root N'[core].[Elevator]', N'[Title] LIKE N''PW%''', @exec;
EXEC #root N'[core].[ElevatorFloor]', N'[Title] LIKE N''PW%''', @exec;
EXEC #root N'[core].[Contract]', N'[Title] LIKE N''PW%'' OR [ContractNumber] LIKE N''PW%''', @exec;
EXEC #root N'[core].[BuildingSpace]', N'[Title] LIKE N''PW%'' OR [SpaceNumber] LIKE N''PW%''', @exec;
EXEC #root N'[core].[BuildingFloor]', N'[Title] LIKE N''PW%''', @exec;
EXEC #root N'[core].[Building]', N'[Title] LIKE N''PW%''', @exec;
EXEC #root N'[fin].[AccountingEntity]', N'[Title] LIKE N''PW%''', @exec;
EXEC #root N'[fin].[FiscalYear]', N'[Title] LIKE N''PW%''', @exec;
EXEC #root N'[fin].[CashAccount]', N'[Title] LIKE N''PW%'' OR [BankName] LIKE N''PW%'' OR [Description] LIKE N''PW%''', @exec;
EXEC #root N'[fin].[ChargePlan]', N'[Description] LIKE N''PW%''', @exec;
EXEC #root N'[fin].[ChargeComponent]', N'[Title] LIKE N''PW%'' OR [Description] LIKE N''PW%''', @exec;
EXEC #root N'[fin].[ChargeDiscount]', N'[Reason] LIKE N''PW%''', @exec;
EXEC #root N'[fin].[ServiceBillingType]', N'[Title] LIKE N''PW%'' OR [Description] LIKE N''PW%''', @exec;
EXEC #root N'[fin].[ServiceBilling]', N'[Title] LIKE N''PW%'' OR [Description] LIKE N''PW%''', @exec;
EXEC #root N'[fin].[Receivable]', N'[Title] LIKE N''PW%''', @exec;
EXEC #root N'[fin].[Receipt]', N'[Description] LIKE N''PW%''', @exec;
EXEC #root N'[fin].[Cheque]', N'[ChequeNumber] LIKE N''PW%'' OR [BankName] LIKE N''PW%'' OR [Description] LIKE N''PW%''', @exec;
EXEC #root N'[fin].[ChequeFate]', N'[Description] LIKE N''PW%''', @exec;
EXEC #root N'[fin].[ExpenseInvoice]', N'[Description] LIKE N''PW%'' OR [PartyInvoiceNumber] LIKE N''PW%''', @exec;
EXEC #root N'[fin].[Forgiveness]', N'[Description] LIKE N''PW%''', @exec;
EXEC #root N'[fin].[FundTransfer]', N'[Description] LIKE N''PW%''', @exec;
EXEC #root N'[fin].[CashTransfer]', N'[Description] LIKE N''PW%''', @exec;
EXEC #root N'[fin].[PartyPayment]', N'[Description] LIKE N''PW%''', @exec;
EXEC #root N'[fin].[Payroll]', N'[Description] LIKE N''PW%''', @exec;
EXEC #root N'[fin].[UnidentifiedDeposit]', N'[BankReference] LIKE N''PW%'' OR [Description] LIKE N''PW%''', @exec;
EXEC #root N'[fin].[BuildingDeposit]', N'[Title] LIKE N''PW%'' OR [Description] LIKE N''PW%''', @exec;
EXEC #root N'[fin].[BuildingDepositMovement]', N'[Description] LIKE N''PW%''', @exec;
EXEC #root N'[fin].[JournalEntry]', N'[Description] LIKE N''PW%''', @exec;
SELECT tbl, SUM(cnt) AS rows_ FROM #plan GROUP BY tbl ORDER BY tbl;
IF @exec = 1
BEGIN
  -- audit-log rows that record changes to PW test records
  DELETE FROM core.DetailedLogChangeData WHERE PrevValue LIKE N'PW%' OR NewValue LIKE N'PW%' OR PrevValueTitle LIKE N'PW%' OR NewValueTitle LIKE N'PW%' OR Description LIKE N'PW%';
  -- rows that point at a person without a foreign key (the persons are gone now)
  DELETE FROM core.ElevatorFloorPerson WHERE NOT EXISTS (SELECT 1 FROM core.Person p WHERE p.Id = core.ElevatorFloorPerson.PersonId);
  DELETE FROM core.Attachment WHERE EntityType = 1 AND NOT EXISTS (SELECT 1 FROM core.Person p WHERE p.Id = core.Attachment.EntityId);
END
IF @exec = 1 COMMIT; ELSE ROLLBACK;
END TRY
BEGIN CATCH
  IF @@TRANCOUNT > 0 ROLLBACK;
  PRINT N'ROLLED BACK: ' + ERROR_MESSAGE();
END CATCH
GO
DECLARE @en nvarchar(max) = N'';
SELECT @en += N'ALTER TABLE ' + QUOTENAME(OBJECT_SCHEMA_NAME(fk.parent_object_id)) + N'.' + QUOTENAME(OBJECT_NAME(fk.parent_object_id)) + N' WITH CHECK CHECK CONSTRAINT ' + QUOTENAME(fk.name) + N';'
FROM sys.foreign_keys fk WHERE fk.referenced_object_id = OBJECT_ID('core.Person');
EXEC (@en);
SELECT 'person_fks_disabled_after', COUNT(*) FROM sys.foreign_keys WHERE referenced_object_id = OBJECT_ID('core.Person') AND (is_disabled = 1 OR is_not_trusted = 1);
