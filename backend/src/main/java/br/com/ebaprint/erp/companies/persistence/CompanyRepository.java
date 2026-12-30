package br.com.ebaprint.erp.companies.persistence;

import br.com.ebaprint.erp.companies.domain.Company;
import java.sql.Timestamp;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

@Repository
public class CompanyRepository {

    private static final RowMapper<Company> ROW_MAPPER = (result, rowNumber) -> new Company(
            result.getObject("id", UUID.class), result.getString("legal_name"), result.getString("trade_name"),
            result.getString("status"), result.getTimestamp("created_at").toInstant(),
            result.getTimestamp("updated_at").toInstant());

    private final JdbcTemplate jdbcTemplate;

    public CompanyRepository(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public Company insert(Company company) {
        jdbcTemplate.update("""
                INSERT INTO companies (id, legal_name, trade_name, status, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """, company.id(), company.legalName(), company.tradeName(), company.status(),
                Timestamp.from(company.createdAt()), Timestamp.from(company.updatedAt()));
        return company;
    }

    public Optional<Company> findById(UUID id) {
        return jdbcTemplate.query("SELECT * FROM companies WHERE id = ?", ROW_MAPPER, id).stream().findFirst();
    }

    public boolean update(Company company) {
        return jdbcTemplate.update("""
                UPDATE companies
                SET legal_name = ?, trade_name = ?, status = ?, updated_at = ?
                WHERE id = ?
                """, company.legalName(), company.tradeName(), company.status(),
                Timestamp.from(company.updatedAt()), company.id()) == 1;
    }
}
