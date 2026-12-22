-- Mirror the 2019 model: a policy can be claimed once. Claiming closes the policy.
delete from claim
where id in (
    select id from (
        select id, row_number() over (partition by policy_id order by submitted_at desc) as rn
        from claim
    ) ranked
    where ranked.rn > 1
);

alter table claim
    add constraint ux_claim_policy unique (policy_id);
