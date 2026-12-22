-- Multiple beneficiaries per quote (1-3), ordered by sort_order.
-- Existing single-embedded beneficiaries become the first entry.

create table quote_beneficiary (
    quote_id     uuid         not null references quote (id) on delete cascade,
    sort_order   integer      not null,
    name         varchar(120) not null,
    gender       varchar(10),
    nrc          varchar(40),
    relationship varchar(60)  not null,
    phone        varchar(30),
    address      varchar(200),
    constraint pk_quote_beneficiary primary key (quote_id, sort_order)
);

insert into quote_beneficiary (quote_id, sort_order, name, gender, nrc, relationship, phone, address)
select id,
       0,
       beneficiary_name,
       beneficiary_gender,
       beneficiary_nrc,
       beneficiary_relationship,
       beneficiary_phone,
       beneficiary_address
from quote
where beneficiary_name is not null;

alter table quote
    drop column beneficiary_name,
    drop column beneficiary_gender,
    drop column beneficiary_nrc,
    drop column beneficiary_relationship,
    drop column beneficiary_phone,
    drop column beneficiary_address;
