/** SMTP boundary lets integration tests capture mail without a network connection. */
import nodemailer from "nodemailer";
import { env } from "../config/env.js";
export interface NotificationMail {
  to: string[];
  replyTo: string;
  subject: string;
  text: string;
  html: string;
}
export interface Mailer {
  send(mail: NotificationMail): Promise<void>;
}
const transport = nodemailer.createTransport({
  host: env.SMTP_HOST,
  port: env.SMTP_PORT,
  secure: env.SMTP_PORT === 465,
  connectionTimeout: 5000,
  socketTimeout: 10000,
  ...(env.SMTP_USER ? { auth: { user: env.SMTP_USER, pass: env.SMTP_PASS } } : {}),
});
const smtpMailer: Mailer = {
  async send(mail) {
    await transport.sendMail({ from: env.SMTP_FROM, ...mail });
  },
};
let mailer: Mailer = smtpMailer;
export function getMailer(): Mailer {
  return mailer;
}
/** Returns a cleanup function so test overrides cannot leak. */
export function setMailer(value: Mailer): () => void {
  const previous = mailer;
  mailer = value;
  return () => {
    mailer = previous;
  };
}
