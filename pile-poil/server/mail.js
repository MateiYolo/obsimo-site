export const mailResend = (cle, from) => async ({ a, sujet, texte }) => {
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${cle}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to: [a], subject: sujet, text: texte }),
  });
  if (!r.ok) throw new Error(`Resend ${r.status} : ${await r.text()}`);
};
