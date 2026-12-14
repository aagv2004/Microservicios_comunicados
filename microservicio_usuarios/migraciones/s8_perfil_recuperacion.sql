-- Ejecutar como propietario de USUARIOS. Admite ejecuciones repetidas.
DECLARE
    existentes NUMBER;
BEGIN
    SELECT COUNT(*) INTO existentes FROM user_tab_columns WHERE table_name = 'USUARIOS' AND column_name = 'BIOGRAFIA';
    IF existentes = 0 THEN EXECUTE IMMEDIATE 'ALTER TABLE usuarios ADD biografia VARCHAR2(280 CHAR)'; END IF;
    SELECT COUNT(*) INTO existentes FROM user_tab_columns WHERE table_name = 'USUARIOS' AND column_name = 'RECUPERACION_HASH';
    IF existentes = 0 THEN EXECUTE IMMEDIATE 'ALTER TABLE usuarios ADD recuperacion_hash VARCHAR2(64 CHAR)'; END IF;
END;
/
