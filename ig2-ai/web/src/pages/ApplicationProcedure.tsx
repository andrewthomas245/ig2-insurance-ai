import ProcedureSteps from "../components/ProcedureSteps";

const steps = [
  "Contact IG2 Insurance Claim Hotline 09 753010834 (24/7) or fill online proposal form and send to IG2 or IG2 authorized agents.",
  "IG2 Insurance receives the documents and verifies the information.",
  "IG2 Staff or Agents will meet with our customers and introduce the policies or you can enter our website.",
  "IG2 Staff or Agents understand the customer’s needs and start giving service and will explain in details of insurance policies, the benefits of the insurance and will calculate premium.",
  "Customers then evaluate the recommendation and select preferred policies.",
  "Upon confirmation, staff or agents will follow up necessary checkup and assessment.",
  "Sign up and policy takes effect."
];

export default function ApplicationProcedure() {
  return (
    <article className="static-page application-page">
      <h1>Application Procedures</h1>
      <ProcedureSteps steps={steps} />
    </article>
  );
}
