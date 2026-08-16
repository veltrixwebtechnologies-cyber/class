import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { AutosaveBadge } from "@/components/AutosaveBadge";
import { useAutosave } from "@/hooks/useAutosave";
import { z } from "zod";
import { Clock, LifeBuoy, Mail, MapPin, Phone } from "lucide-react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { PublicLayout } from "@/components/site/PublicLayout";
import { HelpNote } from "@/components/common/HelpNote";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { submitContactMessage } from "@/lib/contact.functions";

export const Route = createFileRoute("/contact")({
  head: () => ({
    meta: [
      { title: "Contact Meridian Institute" },
      {
        name: "description",
        content:
          "Get in touch with Meridian Institute admissions and student services — campus address, phone, email and enquiry form.",
      },
      { property: "og:title", content: "Contact Meridian Institute" },
      {
        property: "og:description",
        content: "Reach admissions and student services at Meridian Institute.",
      },
    ],
  }),
  component: ContactPage,
});

const faqs = [
  {
    q: "How do I enrol on a course?",
    a: "Create a portal account, open the course you want in the catalogue and request a place on a section. An administrator approves the request and it becomes active in your dashboard.",
  },
  {
    q: "Where do I see my grades and attendance?",
    a: "Sign in and open your student dashboard. Attendance appears as a monthly calendar, coursework marks and tutor feedback under Assignments, and examination grades under Results.",
  },
  {
    q: "What are the AI insights based on?",
    a: "Only your own record — attendance, submitted coursework and examination results. Reports refresh weekly and you can regenerate them on demand from your dashboard.",
  },
  {
    q: "I cannot sign in. What should I do?",
    a: "Use the password reset link on the sign-in page first. If that fails, email support@meridian.edu from the address you registered with and we will restore access.",
  },
  {
    q: "Can I download an academic report?",
    a: "Yes. The Report tab in your dashboard produces a printable academic summary you can save as PDF or export as CSV.",
  },
];

const schema = z.object({
  name: z.string().trim().min(2, "Please enter your name").max(100),
  email: z.string().trim().email("Enter a valid email address").max(255),
  message: z.string().trim().min(10, "Tell us a little more").max(1000),
});

function ContactPage() {
  const [form, setForm] = useState({ name: "", email: "", message: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const autosave = useAutosave({
    formKey: "contact:message",
    value: form,
    onRestore: (draft) => setForm(draft),
    enabled: Boolean(form.name || form.email || form.message),
  });

  const mutation = useMutation({
    mutationFn: (values: z.infer<typeof schema>) => submitContactMessage({ data: values }),
    onSuccess: () => {
      toast.success("Message sent — we'll reply within two working days.");
      setForm({ name: "", email: "", message: "" });
      void autosave.clear();
    },
    onError: () => toast.error("Your message could not be sent. Please try again."),
  });

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = schema.safeParse(form);
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] = issue.message;
      setErrors(next);
      return;
    }
    setErrors({});
    mutation.mutate(parsed.data);
  }

  return (
    <PublicLayout>
      <div className="mx-auto grid w-full max-w-5xl gap-12 px-5 py-16 md:grid-cols-[1fr_1.2fr]">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Contact</p>
          <h1 className="mt-3 text-4xl text-balance-tight">Ask us anything</h1>
          <p className="mt-4 text-muted-foreground">
            Not sure how to join, or stuck somewhere? Write us a message using the form and we will
            reply within two working days.
          </p>
          <HelpNote
            className="mt-8"
            title="Sending a message"
            steps={[
              "Write your name and the email address where we can reach you.",
              "Tell us what you need help with — a few sentences is plenty.",
              "Press Send. You will see a thank-you message when it goes through.",
            ]}
          />

          <ul className="mt-8 space-y-4 text-sm">
            <li className="flex items-start gap-3">
              <MapPin className="mt-0.5 h-4 w-4 text-primary" />
              <span>
                14 Almond Row, Northgate
                <br />
                NG3 7QA
              </span>
            </li>
            <li className="flex items-center gap-3">
              <Mail className="h-4 w-4 text-primary" /> admissions@meridian.edu
            </li>
            <li className="flex items-center gap-3">
              <Phone className="h-4 w-4 text-primary" /> +44 20 7946 0221
            </li>
          </ul>
        </div>

        <form onSubmit={onSubmit} className="rounded-lg border border-border bg-card p-7">
          <div className="space-y-5">
            <div>
              <Label htmlFor="name">Full name</Label>
              <Input
                id="name"
                value={form.name}
                maxLength={100}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="mt-1.5"
              />
              {errors["name"] && <p className="mt-1 text-xs text-destructive">{errors["name"]}</p>}
            </div>
            <div>
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                value={form.email}
                maxLength={255}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="mt-1.5"
              />
              {errors["email"] && (
                <p className="mt-1 text-xs text-destructive">{errors["email"]}</p>
              )}
            </div>
            <div>
              <Label htmlFor="message">Message</Label>
              <Textarea
                id="message"
                rows={6}
                value={form.message}
                maxLength={1000}
                onChange={(e) => setForm({ ...form, message: e.target.value })}
                className="mt-1.5"
              />
              {errors["message"] && (
                <p className="mt-1 text-xs text-destructive">{errors["message"]}</p>
              )}
            </div>
            <Button type="submit" disabled={mutation.isPending} className="w-full">
              {mutation.isPending ? "Sending…" : "Send message"}
            </Button>
            <AutosaveBadge
              status={autosave.status}
              savedAt={autosave.savedAt}
              restored={autosave.restored}
              className="justify-center w-full"
            />
          </div>
        </form>
      </div>

      <section className="border-t border-border bg-paper">
        <div className="mx-auto grid w-full max-w-5xl gap-12 px-5 py-16 md:grid-cols-[1fr_1.2fr]">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Support</p>
            <h2 className="mt-3 font-display text-3xl">Getting help</h2>
            <ul className="mt-6 space-y-4 text-sm">
              <li className="flex items-start gap-3">
                <LifeBuoy className="mt-0.5 h-4 w-4 text-primary" />
                <span>
                  <strong className="font-semibold">Portal &amp; sign-in issues</strong>
                  <br />
                  <span className="text-muted-foreground">
                    support@meridian.edu — weekdays 09:00–17:00
                  </span>
                </span>
              </li>
              <li className="flex items-start gap-3">
                <Clock className="mt-0.5 h-4 w-4 text-primary" />
                <span>
                  <strong className="font-semibold">Student services desk</strong>
                  <br />
                  <span className="text-muted-foreground">
                    Northgate building, ground floor — Mon to Fri, 10:00–16:00
                  </span>
                </span>
              </li>
            </ul>
          </div>

          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">FAQ</p>
            <h2 className="mt-3 font-display text-3xl">Common questions</h2>
            <Accordion type="single" collapsible className="mt-4">
              {faqs.map((faq) => (
                <AccordionItem key={faq.q} value={faq.q}>
                  <AccordionTrigger className="text-left text-sm">{faq.q}</AccordionTrigger>
                  <AccordionContent className="text-sm text-muted-foreground">
                    {faq.a}
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
