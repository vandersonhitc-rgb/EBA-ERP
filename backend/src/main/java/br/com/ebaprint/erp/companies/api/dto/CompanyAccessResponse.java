package br.com.ebaprint.erp.companies.api.dto;

import br.com.ebaprint.erp.companies.domain.Company;
import br.com.ebaprint.erp.companies.domain.CompanyMembership;

public record CompanyAccessResponse(CompanyResponse company, MembershipResponse membership) {
    public static CompanyAccessResponse from(Company company, CompanyMembership membership) {
        return new CompanyAccessResponse(CompanyResponse.from(company), MembershipResponse.from(membership));
    }
}
