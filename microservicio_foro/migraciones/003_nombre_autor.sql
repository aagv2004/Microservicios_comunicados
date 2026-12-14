-- Aplicar como propietario del esquema del foro. Los registros previos conservan su autor_id.
DECLARE
    existentes NUMBER;
BEGIN
    FOR tabla IN (SELECT table_name FROM user_tables WHERE table_name IN ('FORO_TEMAS', 'FORO_COMENTARIOS')) LOOP
        SELECT COUNT(*) INTO existentes FROM user_tab_columns
        WHERE table_name = tabla.table_name AND column_name = 'AUTOR_NOMBRE';
        IF existentes = 0 THEN
            EXECUTE IMMEDIATE 'ALTER TABLE ' || tabla.table_name || ' ADD autor_nombre VARCHAR2(100 CHAR)';
        END IF;
    END LOOP;
END;
/
