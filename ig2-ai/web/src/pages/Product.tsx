import type { ReactNode } from "react";

interface ProductSection {
  title: string;
  icon: string;
  content: ReactNode;
}

const sections: ProductSection[] = [
  {
    title: "Introduction",
    icon: "/img/tree1.png",
    content: (
      <p>
        Short term endowment life policy gives saving benefit, return on premium, tax
        exemption and protection against the financial loss incurred by the death or
        permanent disability of the person insured.
      </p>
    )
  },
  {
    title: "Purpose",
    icon: "/img/health-family.png",
    content: (
      <ul>
        <li>To provide financial support in the case of unexpected tragedies.</li>
        <li>To ensure that the certain amount of money are saved in the desired term.</li>
      </ul>
    )
  },
  {
    title: "Insurable Persons",
    icon: "/img/people1.png",
    content: (
      <ul>
        <li>Anyone who has insurable interest in his or her own life.</li>
        <li>Parent who has insurable interest in the lives of his or her children.</li>
        <li>
          Husband who has an insurable interest in the life of his spouse and vice versa.
        </li>
      </ul>
    )
  },
  {
    title: "Insurable Age",
    icon: "/img/agegroup.jpg",
    content: (
      <>
        <ul>
          <li>Between 10 to 60 years old.</li>
        </ul>
        <p>
          (If the insured person is within 10 -18 years, the approval letter from their
          guardian will be needed.)
        </p>
        <ul>
          <li>
            The person between the age of 10-18 years can insure with the parent's
            agreement.
          </li>
        </ul>
      </>
    )
  },
  {
    title: "Policy Terms",
    icon: "/img/calender.jpg",
    content: (
      <ul>
        <li>5-years</li>
        <li>7-years</li>
        <li>10-years</li>
      </ul>
    )
  },
  {
    title: "Sum Insured",
    icon: "/img/dollor.png",
    content: (
      <ul>
        <li>Minimum 1,000,000 kyats to 50,000,000 kyats.</li>
      </ul>
    )
  },
  {
    title: "Premium Payment",
    icon: "/img/payment.png",
    content: (
      <p>
        Premium payment can be made monthly, quarterly, bi-annually, annually as per
        insured person’s preference.
      </p>
    )
  },
  {
    title: "Premium Rate",
    icon: "/img/calc.png",
    content: (
      <p>
        Premium payment rate will be calculated based on insured's age, policy term ane sum
        insured of the insured person.
      </p>
    )
  },
  {
    title: "Benefit",
    icon: "/img/benefit.png",
    content: (
      <ul className="benefit-list">
        <li>
          <strong>Maturity Benefit</strong>
          <span>
            - Once the policy is mature, the insured can withdraw the sum assured in lump
            sum.
          </span>
        </li>
        <li>
          <strong>Death Benefit</strong>
          <span>
            - If the insured die during the Policy term, sum assured will be paid to
            beneficiary.
          </span>
        </li>
        <li>
          <strong>Total Permanent Disability (TPD) Benefit</strong>
          <span>
            - If the insured is permanently and totally disable due to accident or disease
            with total loss of earning capacity when the policy is in force, the sum
            assured will be paid in lump sum.
          </span>
        </li>
      </ul>
    )
  },
  {
    title: "Exclusions",
    icon: "/img/crosspeople.png",
    content: (
      <>
        <p>
          The policy does not provide Death Benefit due to the following causes and only
          premium paid will be returned.
        </p>
        <ul>
          <li>The occurrences of suicide within one year from policy start date.</li>
          <li>
            Death cases happened within one year from the policy starting date and are
            caused by the existing diseases that are not disclosed intentionally by the
            policy holder.
          </li>
        </ul>
      </>
    )
  }
];

export default function Product() {
  return (
    <article className="static-page product-page">
      <h1>Short Term Endowment Life Insurance</h1>

      <div className="product-sections">
        {sections.map((section) => (
          <section className="product-row" key={section.title}>
            <img src={section.icon} alt="" />
            <div className="product-copy">
              <h2>{section.title}</h2>
              {section.content}
            </div>
          </section>
        ))}
      </div>
    </article>
  );
}
