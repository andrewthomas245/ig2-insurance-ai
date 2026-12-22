export default function Contact() {
  return (
    <article className="static-page contact-page">
      <h1>Contact Us</h1>
      <p>
        Submit your policy/insurance queries or feedback in the form below. Alternatively,
        you may call our GI2 Customer Care, Mondays to Fridays between 8:30 am and 5:30 pm.
      </p>

      <div className="contact-rows">
        <div className="contact-row">
          <img src="/img/phone.png" alt="" width="100" height="100" />
          <div>
            <h2>TALK TO US NOW</h2>
            <p>Call our hotline at:</p>
            <p>
              <strong>(+95) 9753010834</strong>
            </p>
          </div>
        </div>

        <div className="contact-row">
          <img src="/img/home.jpg" alt="" width="100" height="100" />
          <div>
            <h2>SERVICE CENTRE LOCATIONS</h2>
            <p>No. 22, Mingalar Road, Hlaing Township, Yangon.</p>
            <p>
              <strong>info@insurancemyanmar.com</strong>
            </p>
          </div>
        </div>
      </div>
    </article>
  );
}
