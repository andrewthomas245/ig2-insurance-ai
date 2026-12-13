package com.ig2.insurance.domain.quote;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Embeddable
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class Beneficiary {

    @Column(name = "beneficiary_name", nullable = false, length = 120)
    private String name;

    @Enumerated(EnumType.STRING)
    @Column(name = "beneficiary_gender", length = 10)
    private Gender gender;

    @Column(name = "beneficiary_nrc", length = 40)
    private String nrc;

    @Column(name = "beneficiary_relationship", length = 60)
    private String relationship;

    @Column(name = "beneficiary_phone", length = 30)
    private String phone;

    @Column(name = "beneficiary_address", length = 200)
    private String address;
}
