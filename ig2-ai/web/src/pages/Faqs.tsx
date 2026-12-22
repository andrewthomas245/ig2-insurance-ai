const faqs = [
  {
    question: "How does the insured pay for the premium?",
    answer: (
      <p>Premium can be paid in monthly, quarterly, bi-yearly and yearly basis.</p>
    )
  },
  {
    question: "How do you calculate premium for Short term Endowment Life Insurance?",
    answer: (
      <p>
        Premium will be calculated based on Age of Insured, Policy term and Sum Insured
        Amount.
      </p>
    )
  },
  {
    question: "Can the insured get benefit for injury due to accident?",
    answer: (
      <p>
        You should buy personal accident insurance if you want to get benefit for injury
        due to accident.
      </p>
    )
  },
  {
    question: "Do You Need An Endowment Life Insurance Policy?",
    answer: (
      <p>
        Whether you are young, you tend to splurge too much and save nothing. You love to
        buy new clothes, gadgets, accessories and so on. In short, you hardly have any
        count of your spending! However, there are so many means to save your hard-earned
        money. One of the best options available is endowment plans. It dually benefits you
        by getting a life cover and saving at the same time. If these are your financial
        objectives, then you must buy endowment insurance.
      </p>
    )
  },
  {
    question: "What Is An Endowment Life Insurance Policy?",
    answer: (
      <p>
        An endowment policy is a life insurance contract designed to pay a lump sum after a
        specific term on its ‘maturity’ or unfortunate demise of the policy holder. In
        literal terms, the best suitable endowment policy will serve as both saving and
        protection. Such policies will provide maturity and death benefit both; The
        maturity benefit is payable if the policy holder survives until the end of the
        policy term and pays the entire premium.
      </p>
    )
  },
  {
    question: "Who Should Buy An Endowment Life Insurance Policy?",
    answer: (
      <ol>
        <li>
          It’s a fantastic saving option for people who have a regular flow of income, such
          as salaried persons, professionals, and businessmen, etc.
        </li>
        <li>
          It’s also wise for people who are not great at saving and who tend to spend
          extravagantly.
        </li>
        <li>People with zero risk-appetite should opt for such plans where the returns are guaranteed.</li>
      </ol>
    )
  },
  {
    question: "What should you consider before buying an endowment plan?",
    answer: (
      <ol>
        <li>Characteristics of an endowment plan</li>
        <li>Conditions for purchasing the plan</li>
        <li>The purpose of purchasing an endowment plan</li>
      </ol>
    )
  }
];

export default function Faqs() {
  return (
    <article className="static-page faqs-page">
      <h1>FAQs</h1>
      <p className="faq-intro">
        Here are some frequently asked questions about Short Term Endownment Life
        Insurance.
      </p>

      <div className="faq-list">
        {faqs.map((faq) => (
          <details className="faq-item" key={faq.question}>
            <summary>{faq.question}</summary>
            <div className="faq-answer">{faq.answer}</div>
          </details>
        ))}
      </div>
    </article>
  );
}
