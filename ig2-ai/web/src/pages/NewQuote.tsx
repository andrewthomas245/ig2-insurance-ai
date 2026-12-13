import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api/client";
import type { CreateQuoteInput, Gender, PaymentFrequency } from "../api/types";
import { errorMessage } from "../lib/format";

interface FormState {
  insuredName: string;
  gender: Gender;
  fatherName: string;
  dateOfBirth: string;
  nrc: string;
  occupation: string;
  contactPhone: string;
  residenceNo: string;
  roadStreet: string;
  township: string;
  city: string;
  beneficiaryName: string;
  beneficiaryGender: Gender;
  beneficiaryNrc: string;
  relationship: string;
  beneficiaryPhone: string;
  beneficiaryAddress: string;
  sumInsured: number;
  termYears: number;
  paymentFrequency: PaymentFrequency;
}

const INITIAL: FormState = {
  insuredName: "",
  gender: "MALE",
  fatherName: "",
  dateOfBirth: "1990-01-01",
  nrc: "",
  occupation: "",
  contactPhone: "",
  residenceNo: "",
  roadStreet: "",
  township: "",
  city: "",
  beneficiaryName: "",
  beneficiaryGender: "FEMALE",
  beneficiaryNrc: "",
  relationship: "Spouse",
  beneficiaryPhone: "",
  beneficiaryAddress: "",
  sumInsured: 50_000_000,
  termYears: 10,
  paymentFrequency: "ANNUAL"
};

export default function NewQuote() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<FormState>(INITIAL);
  const [validationError, setValidationError] = useState<string | null>(null);

  const create = useMutation({
    mutationFn: (input: CreateQuoteInput) => api.createQuote(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["quotes"] });
      navigate("/quotes");
    }
  });

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    setValidationError(null);
    if (!form.insuredName.trim() || !form.nrc.trim() || !form.occupation.trim()) {
      setValidationError("Insured name, NRC and occupation are required.");
      return;
    }
    create.mutate({
      productCode: "ENDOWMENT",
      sumInsured: Number(form.sumInsured),
      termYears: Number(form.termYears),
      paymentFrequency: form.paymentFrequency,
      insuredName: form.insuredName.trim(),
      gender: form.gender,
      fatherName: form.fatherName.trim() || undefined,
      dateOfBirth: form.dateOfBirth,
      nrc: form.nrc.trim(),
      occupation: form.occupation.trim(),
      contactPhone: form.contactPhone.trim(),
      address: {
        residenceNo: form.residenceNo.trim(),
        roadStreet: form.roadStreet.trim(),
        township: form.township.trim(),
        city: form.city.trim()
      },
      beneficiary: {
        name: form.beneficiaryName.trim(),
        gender: form.beneficiaryGender,
        nrc: form.beneficiaryNrc.trim() || undefined,
        relationship: form.relationship.trim(),
        phone: form.beneficiaryPhone.trim() || undefined,
        address: form.beneficiaryAddress.trim() || undefined
      }
    });
  }

  return (
    <div className="container page">
      <div className="page-head">
        <div>
          <h1>New quote</h1>
          <p className="muted">Premium is calculated server-side from the rate table.</p>
        </div>
        <Link className="btn btn-ghost" to="/quotes">
          Cancel
        </Link>
      </div>

      {(validationError || create.error) && (
        <div className="alert alert-error">{validationError ?? errorMessage(create.error)}</div>
      )}

      <form onSubmit={submit} className="quote-form">
        <section className="card">
          <h2>Insured person</h2>
          <div className="form-grid">
            <label className="field">
              <span>Full name</span>
              <input required value={form.insuredName} onChange={(e) => set("insuredName", e.target.value)} />
            </label>
            <label className="field">
              <span>Gender</span>
              <select value={form.gender} onChange={(e) => set("gender", e.target.value as Gender)}>
                <option value="MALE">Male</option>
                <option value="FEMALE">Female</option>
                <option value="OTHER">Other</option>
              </select>
            </label>
            <label className="field">
              <span>Date of birth</span>
              <input
                type="date"
                required
                value={form.dateOfBirth}
                onChange={(e) => set("dateOfBirth", e.target.value)}
              />
            </label>
            <label className="field">
              <span>Father's name</span>
              <input value={form.fatherName} onChange={(e) => set("fatherName", e.target.value)} />
            </label>
            <label className="field">
              <span>NRC</span>
              <input required value={form.nrc} onChange={(e) => set("nrc", e.target.value)} />
            </label>
            <label className="field">
              <span>Occupation</span>
              <input required value={form.occupation} onChange={(e) => set("occupation", e.target.value)} />
            </label>
            <label className="field">
              <span>Contact phone</span>
              <input required value={form.contactPhone} onChange={(e) => set("contactPhone", e.target.value)} />
            </label>
          </div>
        </section>

        <section className="card">
          <h2>Address</h2>
          <div className="form-grid">
            <label className="field">
              <span>Residence no.</span>
              <input required value={form.residenceNo} onChange={(e) => set("residenceNo", e.target.value)} />
            </label>
            <label className="field">
              <span>Road / street</span>
              <input required value={form.roadStreet} onChange={(e) => set("roadStreet", e.target.value)} />
            </label>
            <label className="field">
              <span>Township</span>
              <input required value={form.township} onChange={(e) => set("township", e.target.value)} />
            </label>
            <label className="field">
              <span>City</span>
              <input required value={form.city} onChange={(e) => set("city", e.target.value)} />
            </label>
          </div>
        </section>

        <section className="card">
          <h2>Beneficiary</h2>
          <div className="form-grid">
            <label className="field">
              <span>Full name</span>
              <input
                required
                value={form.beneficiaryName}
                onChange={(e) => set("beneficiaryName", e.target.value)}
              />
            </label>
            <label className="field">
              <span>Gender</span>
              <select
                value={form.beneficiaryGender}
                onChange={(e) => set("beneficiaryGender", e.target.value as Gender)}
              >
                <option value="MALE">Male</option>
                <option value="FEMALE">Female</option>
                <option value="OTHER">Other</option>
              </select>
            </label>
            <label className="field">
              <span>Relationship</span>
              <input
                required
                value={form.relationship}
                onChange={(e) => set("relationship", e.target.value)}
              />
            </label>
            <label className="field">
              <span>NRC</span>
              <input value={form.beneficiaryNrc} onChange={(e) => set("beneficiaryNrc", e.target.value)} />
            </label>
            <label className="field">
              <span>Phone</span>
              <input value={form.beneficiaryPhone} onChange={(e) => set("beneficiaryPhone", e.target.value)} />
            </label>
            <label className="field">
              <span>Address</span>
              <input
                value={form.beneficiaryAddress}
                onChange={(e) => set("beneficiaryAddress", e.target.value)}
              />
            </label>
          </div>
        </section>

        <section className="card">
          <h2>Cover</h2>
          <div className="form-grid">
            <label className="field">
              <span>Sum insured (MMK)</span>
              <input
                type="number"
                min={1_000_000}
                step={100_000}
                required
                value={form.sumInsured}
                onChange={(e) => set("sumInsured", Number(e.target.value))}
              />
            </label>
            <label className="field">
              <span>Term</span>
              <select value={form.termYears} onChange={(e) => set("termYears", Number(e.target.value))}>
                <option value={5}>5 years</option>
                <option value={7}>7 years</option>
                <option value={10}>10 years</option>
              </select>
            </label>
            <label className="field">
              <span>Payment frequency</span>
              <select
                value={form.paymentFrequency}
                onChange={(e) => set("paymentFrequency", e.target.value as PaymentFrequency)}
              >
                <option value="MONTHLY">Monthly</option>
                <option value="QUARTERLY">Quarterly</option>
                <option value="SEMI_ANNUAL">Semi-annual</option>
                <option value="ANNUAL">Annual</option>
              </select>
            </label>
          </div>
        </section>

        <div className="form-actions">
          <Link className="btn btn-ghost" to="/quotes">
            Cancel
          </Link>
          <button className="btn btn-primary" type="submit" disabled={create.isPending}>
            {create.isPending ? "Creating…" : "Create draft quote"}
          </button>
        </div>
      </form>
    </div>
  );
}
