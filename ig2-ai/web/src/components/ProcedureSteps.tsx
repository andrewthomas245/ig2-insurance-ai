interface ProcedureStepsProps {
  steps: string[];
}

export default function ProcedureSteps({ steps }: ProcedureStepsProps) {
  return (
    <ol className="claim-steps">
      {steps.map((step, index) => (
        <li className="claim-step" key={index}>
          <span className="claim-badge">Step {index + 1}</span>
          <p>{step}</p>
        </li>
      ))}
    </ol>
  );
}
