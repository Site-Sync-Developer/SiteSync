import { sendMail } from './mail';

function escapeHtml(input: string): string {
  return input
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

export interface MaterialListEmailItem {
  name: string;
  quantity: number;
  unit: string;
  notes?: string | null;
}

export interface MaterialListEmailInput {
  to: string[];
  jobNumber?: string | null;
  jobName: string;
  siteAddress?: string | null;
  submittedByName: string;
  priority: 'normal' | 'urgent';
  deliverByLabel: string;
  notes?: string | null;
  items: MaterialListEmailItem[];
}

function formatQuantity(value: number): string {
  if (Number.isInteger(value)) return String(value);
  return String(Math.round(value * 1000) / 1000);
}

/** Send one email per recipient. Returns addresses that Resend accepted. */
export async function sendMaterialListEmail(input: MaterialListEmailInput): Promise<string[]> {
  const recipients = [...new Set(input.to.map((address) => address.trim()).filter(Boolean))];
  if (recipients.length === 0) return [];

  const jobLabel = input.jobNumber?.trim()
    ? `${input.jobNumber.trim()} — ${input.jobName}`
    : input.jobName;
  const priorityLabel = input.priority === 'urgent' ? 'Urgent' : 'Normal';
  const deliverLabel = input.deliverByLabel?.trim() || 'Not set';
  const addressLabel = input.siteAddress?.trim() || 'Not recorded';
  const notesLabel = input.notes?.trim() || 'None';
  const subjectPrefix = input.priority === 'urgent' ? 'URGENT: ' : '';
  const subject = `${subjectPrefix}Material list for ${jobLabel}`;

  const textLines = [
    'A material list has been submitted in SiteSync.',
    '',
    `Job: ${jobLabel}`,
    `Site address: ${addressLabel}`,
    `Submitted by: ${input.submittedByName}`,
    `Deliver by: ${deliverLabel}`,
    `Priority: ${priorityLabel}`,
    `Notes: ${notesLabel}`,
    '',
    'Materials:',
    ...input.items.map((item, index) => {
      const note = item.notes?.trim() ? ` — ${item.notes.trim()}` : '';
      return `${index + 1}. ${item.name} — ${formatQuantity(item.quantity)} ${item.unit}${note}`;
    }),
  ];
  const text = textLines.join('\n');

  const rows = input.items
    .map((item) => {
      return `<tr>
        <td style="padding:8px 10px;border-bottom:1px solid #eee;">${escapeHtml(item.name)}</td>
        <td style="padding:8px 10px;border-bottom:1px solid #eee;">${escapeHtml(formatQuantity(item.quantity))}</td>
        <td style="padding:8px 10px;border-bottom:1px solid #eee;">${escapeHtml(item.unit)}</td>
        <td style="padding:8px 10px;border-bottom:1px solid #eee;">${escapeHtml(item.notes?.trim() || '—')}</td>
      </tr>`;
    })
    .join('');

  const html = `
    <div style="margin:0;padding:24px;background:#f4f3f8;font-family:Segoe UI,Arial,sans-serif;color:#1f1f1f;">
      <div style="max-width:640px;margin:0 auto;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #ece7f6;">
        <div style="background:#4a026f;padding:18px 24px;">
          <div style="font-size:22px;font-weight:700;color:#ffffff;">SiteSync</div>
          <div style="font-size:13px;color:#eadcf5;margin-top:4px;">Material list for the Contracts Manager</div>
        </div>
        <div style="padding:24px;">
          <p style="margin:0 0 16px 0;font-size:15px;line-height:1.5;">A site material list has been submitted and is ready to order.</p>
          <div style="margin:0 0 16px 0;padding:14px 16px;border-radius:10px;background:#f6f0fa;border:1px solid #e4d4f2;">
            <div style="font-size:12px;font-weight:700;letter-spacing:0.04em;text-transform:uppercase;color:#4a026f;">Deliver by</div>
            <div style="font-size:20px;font-weight:700;color:#2b1f39;margin-top:4px;">${escapeHtml(deliverLabel)}</div>
          </div>
          <table style="width:100%;border-collapse:collapse;margin:0 0 16px 0;font-size:14px;">
            <tr><td style="padding:4px 0;color:#555;width:140px;">Job</td><td style="padding:4px 0;"><strong>${escapeHtml(jobLabel)}</strong></td></tr>
            <tr><td style="padding:4px 0;color:#555;">Site address</td><td style="padding:4px 0;">${escapeHtml(addressLabel)}</td></tr>
            <tr><td style="padding:4px 0;color:#555;">Submitted by</td><td style="padding:4px 0;">${escapeHtml(input.submittedByName)}</td></tr>
            <tr><td style="padding:4px 0;color:#555;">Priority</td><td style="padding:4px 0;">${escapeHtml(priorityLabel)}</td></tr>
            <tr><td style="padding:4px 0;color:#555;">Deliver by</td><td style="padding:4px 0;"><strong>${escapeHtml(deliverLabel)}</strong></td></tr>
          </table>
          <p style="margin:0 0 8px 0;font-size:14px;"><strong>Notes</strong></p>
          <p style="margin:0 0 16px 0;font-size:14px;line-height:1.5;color:#333;">${escapeHtml(notesLabel)}</p>
          <table style="width:100%;border-collapse:collapse;font-size:14px;">
            <thead>
              <tr style="background:#f7f2fb;text-align:left;">
                <th style="padding:8px 10px;">Item</th>
                <th style="padding:8px 10px;">Quantity</th>
                <th style="padding:8px 10px;">Unit</th>
                <th style="padding:8px 10px;">Note</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  const sent: string[] = [];
  for (const to of recipients) {
    try {
      const ok = await sendMail({ to, subject, text, html });
      if (ok) sent.push(to);
    } catch (err) {
      console.error('[material-lists] email send threw', err);
    }
  }
  return sent;
}
