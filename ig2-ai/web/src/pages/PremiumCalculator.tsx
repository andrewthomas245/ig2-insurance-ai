import CalculatorCard from "../components/CalculatorCard";

export default function PremiumCalculator() {
  return (
    <article className="static-page calculator-page">
      <h1>Premium Calculator</h1>
      <p className="calculator-intro">
        Estimate your Short Term Endowment Life Insurance premium by choosing the policy term,
        insured person’s age and sum insured. The annual, monthly, quarterly and semi-annual
        amounts are calculated from the same rate table used for policies.
      </p>
      <CalculatorCard
        id="premium-calculator"
        className="card calculator calculator-embedded"
        title="Calculate your premium"
      />
    </article>
  );
}
