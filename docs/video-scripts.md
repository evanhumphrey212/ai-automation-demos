# Video scripts

Two videos, 2–3 minutes each. Record the screen at 1440 wide with the browser zoomed to 110%. Use Cap (free) or the macOS screen recorder (Cmd+Shift+5). Talk over the screen; the script is a guide, not something to read word for word.

## Video 1: Lead intake (about 2.5 minutes)

| Shot | On screen | What to say |
| --- | --- | --- |
| 1 | Home page | "Small businesses lose leads because someone has to read every inquiry, decide if it's real, type it into the CRM and write back. This automates that, with a person kept in the loop." |
| 2 | Lead page, pick "Dental practice, $6,000 budget", Run | "Here's a real-looking inquiry. Claude reads it and fills in this routing slip." |
| 3 | Slip, top to bottom | "It pulled out the company, budget and timeline. It scored the lead against a written rubric, and here's why. It labeled it hot and drafted a reply, which is never sent automatically." |
| 4 | The stamp | "Because it's a hot lead with a $6,000 budget, it goes to a person instead of straight to the CRM. That rule lives in code, not in the prompt, so it always applies." |
| 5 | Pick "Tries to trick the AI", Run | "This one tells the AI to mark it hot. It doesn't work: the visitor's text is treated as data, and the lead is judged on what it actually says." |
| 6 | Review queue | "Anything uncertain lands here. A person approves the AI's answer or corrects it." |
| 7 | n8n canvas: Demo Co lead intake | "The same automation in n8n, with the same prompt, the same schema and the same rules. It writes to a Google Sheet CRM and saves the reply as a Gmail draft." |
| 8 | Google Sheet with Leads and Review tabs, then the Gmail drafts | "Here are the rows it wrote, and here's the draft reply, ready for someone to send." |
| 9 | Test results page | "Both versions were scored on 40 labeled leads: 97.5% labeled correctly, every email, company and budget pulled out correctly, no failed runs, and about six hundredths of a cent per lead." |
| 10 | GitHub repo | "The code, the test sets and the n8n workflows are all on GitHub." |

## Video 2: Inbox triage (about 2.5 minutes)

| Shot | On screen | What to say |
| --- | --- | --- |
| 1 | Triage page | "A shared inbox gets invoices, receipts, quote requests, support emails and spam. Someone has to sort it and type the invoices in. This does the sorting and the typing, and checks the math." |
| 2 | Pick "Invoice with PDF", Run | "An invoice with a PDF attached. It sorted it as an invoice and pulled the vendor, amount, due date and invoice number from the PDF." |
| 3 | Slip: "Checked the math: it adds up", Filed stamp | "Code adds up the line items and checks subtotal plus tax against the total. This one adds up, so it's filed." |
| 4 | Pick "Invoice whose numbers don't add up", Run | "This invoice's line items come to $510 but the subtotal says $540. That's caught, and it goes to a person instead of being paid." |
| 5 | Pick "Support request", Run | "A support email gets a drafted reply, which is never sent automatically." |
| 6 | Upload any non-PDF, Run | "Bad input gets a clear message before any AI call is made." |
| 7 | n8n canvas: Demo Co inbox triage | "The n8n version uses the same prompt and rules. It saves the PDF to Google Drive and logs each email to a Filed or Review tab." |
| 8 | Drive folder, then the Inbox Log sheet | "Here are the filed PDFs and the log, with the Drive link on every row." |
| 9 | Test results page | "On 40 labeled emails, both versions sorted every email correctly, pulled every invoice field correctly, and caught all three invoices with planted math errors." |

## After recording

Upload both videos to YouTube as **Unlisted**. Then send me the links, and I'll add them to the README and the site.
