package com.ig2.insurance.domain.quote;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Embeddable
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class Address {

    @Column(name = "residence_no", length = 30)
    private String residenceNo;

    @Column(name = "road_street", length = 120)
    private String roadStreet;

    @Column(name = "township", length = 80)
    private String township;

    @Column(name = "city", length = 80)
    private String city;
}
