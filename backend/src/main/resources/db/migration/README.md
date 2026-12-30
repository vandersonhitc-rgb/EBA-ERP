# Flyway migrations

Place PostgreSQL migrations in this directory using Flyway's `V<version>__<description>.sql` naming convention.

No domain migration is included yet: this foundation does not create business tables or sample records. `spring.flyway.clean-disabled` is enabled to prevent accidental schema cleaning. Review and test every future migration against a disposable PostgreSQL database before applying it to real data.
