package org.lions.backend.support;

import org.flywaydb.core.Flyway;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.flyway.FlywayMigrationStrategy;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.sql.Connection;
import java.sql.SQLException;

/**
 * Testes em PostgreSQL (só no classpath de testes, registrado pelo component scan): cada contexto Spring começa com o schema limpo e as migrations do Flyway reaplicadas.
 * <p>
 * Por segurança, só limpa bancos cujo nome termina em {@code test} (ex.: {@code lionstest}). Bancos descartáveis com
 * outro nome (o PostgreSQL de produção recriado no CI) exigem {@code LIONS_TEST_ALLOW_DATABASE_RESET=true}.
 */
@Configuration(proxyBeanMethods = false)
public class TestDatabaseResetConfig {

    @Bean
    FlywayMigrationStrategy cleanThenMigrate(
            @Value("${lions.test.allow-database-reset:false}") boolean allowAnyDatabase) {
        return flyway -> {
            String database = currentDatabase(flyway);
            if (!allowAnyDatabase && !database.endsWith("test")) {
                throw new IllegalStateException("Recusando limpar o banco '" + database
                        + "': os testes só limpam bancos cujo nome termina em 'test'. Para um banco descartável, "
                        + "defina LIONS_TEST_ALLOW_DATABASE_RESET=true.");
            }
            flyway.clean();
            flyway.migrate();
        };
    }

    private static String currentDatabase(Flyway flyway) {
        try (Connection connection = flyway.getConfiguration().getDataSource().getConnection()) {
            return connection.getCatalog();
        } catch (SQLException e) {
            throw new IllegalStateException("Não foi possível identificar o banco de testes.", e);
        }
    }
}
