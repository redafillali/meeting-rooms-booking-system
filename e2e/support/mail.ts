const MAILPIT = process.env.MAILPIT_URL ?? 'http://127.0.0.1:8025';

export async function clearMail() {
  await fetch(`${MAILPIT}/api/v1/messages`, { method: 'DELETE' });
}

type Summary = { ID: string; To: { Address: string }[]; Subject: string };

/** Waits for a message to an address and returns its text and its link, on the test origin. */
export async function waitForMail(to: string, baseURL: string) {
  for (let i = 0; i < 40; i++) {
    const list = (await (await fetch(`${MAILPIT}/api/v1/messages`)).json()) as {
      messages: Summary[];
    };
    const found = list.messages.find((m) => m.To.some((t) => t.Address === to));
    if (found) {
      const full = (await (await fetch(`${MAILPIT}/api/v1/message/${found.ID}`)).json()) as {
        Text: string;
      };
      const raw = /https?:\/\/\S+/.exec(full.Text)![0];
      // The app writes links with its public origin; the browser reaches it at baseURL.
      return { subject: found.Subject, text: full.Text, link: baseURL + new URL(raw).pathname };
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`no mail for ${to}`);
}

export async function mailCountFor(to: string) {
  const list = (await (await fetch(`${MAILPIT}/api/v1/messages`)).json()) as {
    messages: Summary[];
  };
  return list.messages.filter((m) => m.To.some((t) => t.Address === to)).length;
}
