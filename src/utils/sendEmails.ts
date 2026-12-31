import nodemailer from "nodemailer";

const emailPort = Number(process.env.EMAIL_PORT) || 465;
const emailSecure =
  process.env.EMAIL_SECURE !== undefined
    ? process.env.EMAIL_SECURE === "true"
    : emailPort === 465;

// Transporter configuration
const transporter = nodemailer.createTransport({
  host: process.env.EMAIL_HOST || "smtp.gmail.com",
  port: emailPort,
  secure: emailSecure,
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

const PLATFORM_NAME = "WegoStores";

const getFromAddress = (brandName?: string) => ({
  name: brandName || process.env.EMAIL_FROM_NAME || PLATFORM_NAME,
  address: process.env.EMAIL_USER || "",
});

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export const sendEmail = async (to: string, subject: string, text: string) => {
  try {
    const info = await transporter.sendMail({
      from: getFromAddress(),
      to: to,
      subject: subject,
      text: text,
      html: `<div style="font-family: Arial; direction: rtl; padding: 20px;">
        <h2>كود التحقق</h2>
        <p style="font-size: 24px; font-weight: bold;">${escapeHtml(text)}</p>
      </div>`,
    });
    return info;
  } catch (err: any) {
    console.error("Error:", err.message);
    throw err;
  }
};

export interface PackageUpgradeEmailParams {
  to: string;
  userName: string;
  subdomain: string;
  orders: number;
  ordersTo: number;
  /** Affiliate brand of the store. Omit for a direct client. */
  brandName?: string;
}

export const sendPackageUpgradeEmail = async ({
  to,
  userName,
  subdomain,
  orders,
  ordersTo,
  brandName: affiliateBrand,
}: PackageUpgradeEmailParams) => {
  const brandName = affiliateBrand || PLATFORM_NAME;
  const safeName = escapeHtml(userName);
  const safeBrand = escapeHtml(brandName);
  const safeSubdomain = escapeHtml(subdomain);
  const subject = "تنبيه هام: وصلت إلى الحد الأقصى للطلبات — يرجى ترقية باقتك";
  const text = [
    `مرحباً ${userName}،`,
    `نود إعلامك بأن متجرك (${subdomain}) قد وصل إلى الحد الأقصى المسموح به للطلبات في باقتك الحالية (${orders} من ${ordersTo} طلب).`,
    "لضمان استمرار استقبال طلبات عملائك دون أي انقطاع، يرجى ترقية باقتك الحالية إلى باقة أعلى.",
    `مع تحيات فريق ${brandName}`,
  ].join("\n");

  const html = `
  <div style="margin:0;padding:24px;background-color:#f4f6f9;font-family:'Segoe UI',Tahoma,Arial,sans-serif;direction:rtl;text-align:right;color:#1f2937;">
    <div style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e5e7eb;box-shadow:0 4px 12px rgba(0,0,0,0.05);">
      <div style="background:linear-gradient(135deg,#1d4ed8,#2563eb);padding:24px 28px;color:#ffffff;">
        <h1 style="margin:0;font-size:20px;font-weight:700;">تنبيه استهلاك الباقة — ${safeBrand}</h1>
        <p style="margin:6px 0 0;font-size:13px;opacity:0.9;">إشعار مهم بخصوص حد الطلبات في متجرك</p>
      </div>
      <div style="padding:28px;">
        <p style="margin:0 0 14px;font-size:16px;font-weight:600;">مرحباً ${safeName}،</p>
        <p style="margin:0 0 16px;font-size:14px;line-height:1.8;color:#374151;">
          نود إعلامك بأن متجرك قد وصل إلى <strong>الحد الأقصى للطلبات</strong> المتاح ضمن باقتك الحالية.
          لضمان استمرار عمل متجرك واستقبال طلبات عملائك بسلاسة دون انقطاع، نرجو منك <strong>ترقية الباقة (Upgrade Package)</strong> إلى باقة أكبر.
        </p>
        <div style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:8px;padding:16px 18px;margin:18px 0;">
          <table style="width:100%;border-collapse:collapse;font-size:14px;">
            <tr>
              <td style="padding:6px 0;color:#6b7280;">النطاق الفرعي (Subdomain):</td>
              <td style="padding:6px 0;font-weight:600;text-align:left;direction:ltr;">${safeSubdomain}</td>
            </tr>
            <tr>
              <td style="padding:6px 0;color:#6b7280;">عدد الطلبات المنفذة:</td>
              <td style="padding:6px 0;font-weight:700;color:#dc2626;text-align:left;">${orders}</td>
            </tr>
            <tr>
              <td style="padding:6px 0;color:#6b7280;">الحد الأقصى للباقة الحالية:</td>
              <td style="padding:6px 0;font-weight:700;color:#111827;text-align:left;">${ordersTo}</td>
            </tr>
          </table>
        </div>
        <p style="margin:18px 0 0;font-size:13px;line-height:1.7;color:#4b5563;">
          يمكنك طلب ترقية الباقة الآن من خلال لوحة التحكم أو بالتواصل مع فريق الدعم الفني لمساعدتك فوراً.
        </p>
      </div>
      <div style="background:#f9fafb;padding:14px 28px;border-top:1px solid #e5e7eb;font-size:12px;color:#6b7280;text-align:center;">
        مع أطيب التحيات، فريق ${safeBrand}
      </div>
    </div>
  </div>`;

  const info = await transporter.sendMail({
    from: getFromAddress(affiliateBrand),
    to,
    subject,
    text,
    html,
  });
  return info;
};

export interface VerificationCodeEmailParams {
  to: string;
  userName: string;
  subdomain: string;
  code: string;
  /** Affiliate brand of the store. Omit for a direct client. */
  brandName?: string;
}

export const sendVerificationCodeEmail = async ({
  to,
  userName,
  subdomain,
  code,
  brandName: affiliateBrand,
}: VerificationCodeEmailParams) => {
  const brandName = affiliateBrand || PLATFORM_NAME;
  const safeName = escapeHtml(userName);
  const safeBrand = escapeHtml(brandName);
  const safeSubdomain = escapeHtml(subdomain);
  const safeCode = escapeHtml(code);
  const subject = `كود تفعيل حسابك ومتجرك — ${brandName} | Email Verification Code`;
  const text = [
    `مرحباً ${userName}،`,
    `شكراً لتسجيلك في ${brandName}. لتفعيل متجرك (${subdomain})، يرجى إدخال كود التحقق التالي:`,
    `كود التحقق: ${code}`,
    "لا تشارك هذا الكود مع أي شخص.",
    `Hello ${userName}, your ${brandName} verification code for (${subdomain}) is: ${code}`,
  ].join("\n");

  const html = `
  <div style="margin:0;padding:32px 16px;background-color:#f3f4f6;font-family:'Segoe UI',Tahoma,Arial,sans-serif;color:#111827;">
    <div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e5e7eb;box-shadow:0 10px 25px rgba(15,23,42,0.06);">
      <div style="background:linear-gradient(135deg,#1e3a8a 0%,#2563eb 100%);padding:28px 32px;text-align:center;color:#ffffff;">
        <div style="display:inline-block;background:rgba(255,255,255,0.16);padding:6px 14px;border-radius:999px;font-size:12px;font-weight:600;letter-spacing:0.6px;text-transform:uppercase;margin-bottom:10px;">
          ${safeBrand}
        </div>
        <h1 style="margin:0;font-size:22px;font-weight:700;line-height:1.4;">تفعيل الحساب والمتجر</h1>
        <p style="margin:6px 0 0;font-size:13px;opacity:0.9;">Store &amp; Email Verification</p>
      </div>

      <div style="padding:32px;direction:rtl;text-align:right;">
        <p style="margin:0 0 12px;font-size:16px;font-weight:600;color:#111827;">مرحباً ${safeName}،</p>
        <p style="margin:0 0 20px;font-size:14px;line-height:1.8;color:#4b5563;">
          شكراً لانضمامك إلى <strong>${safeBrand}</strong>! لتأكيد بريدك الإلكتروني وتفعيل متجرك وإنشاء النطاق الفرعي الخاص بك:
        </p>

        <div style="text-align:center;margin:0 0 20px;">
          <span style="display:inline-block;background:#eff6ff;color:#1d4ed8;border:1px solid #bfdbfe;border-radius:8px;padding:6px 14px;font-size:13px;font-weight:600;direction:ltr;">
            ${safeSubdomain}
          </span>
        </div>

        <div style="background:#f8fafc;border:2px dashed #93c5fd;border-radius:12px;padding:22px 16px;text-align:center;margin:0 0 24px;">
          <div style="font-size:12px;color:#64748b;margin-bottom:8px;font-weight:600;">
            كود التحقق الخاص بك (Verification Code)
          </div>
          <div style="font-family:'Courier New',Courier,monospace;font-size:34px;font-weight:800;letter-spacing:10px;color:#1e40af;direction:ltr;padding-left:10px;">
            ${safeCode}
          </div>
        </div>

        <div style="background:#fffbeb;border-right:4px solid #f59e0b;border-radius:6px;padding:12px 14px;font-size:12.5px;line-height:1.7;color:#92400e;">
          <strong>تنبيه أمني:</strong> لا تشارك هذا الكود مع أي شخص. إذا لم تقم بطلب إنشاء حساب على ${safeBrand}، يمكنك تجاهل هذه الرسالة بأمان.
        </div>
      </div>

      <div style="background:#f9fafb;padding:16px 32px;border-top:1px solid #e5e7eb;text-align:center;font-size:12px;color:#6b7280;">
        © ${new Date().getFullYear()} ${safeBrand} — جميع الحقوق محفوظة
      </div>
    </div>
  </div>`;

  return transporter.sendMail({
    from: getFromAddress(affiliateBrand),
    to,
    subject,
    text,
    html,
  });
};

/** Tells an affiliate about the super admin's decision on its account. */
export const sendAffiliateDecisionEmail = async (params: {
  to: string;
  name: string;
  approved: boolean;
  reason?: string;
}) => {
  const { to, name, approved, reason } = params;
  const subject = approved
    ? "تمت الموافقة على حسابك — WegoStores"
    : "تم رفض طلب انضمامك — WegoStores";
  const lines = approved
    ? ["تمت مراجعة بياناتك والموافقة على حسابك.", "يمكنك الآن تسجيل الدخول وإنشاء الدومين الخاص بك."]
    : [
        "تمت مراجعة بياناتك ولم تتم الموافقة على حسابك.",
        `السبب: ${reason ?? ""}`,
        "يمكنك التسجيل مرة أخرى بنفس البريد الإلكتروني بعد تصحيح البيانات.",
      ];

  return transporter.sendMail({
    from: getFromAddress(),
    to,
    subject,
    text: [`مرحباً ${name}،`, ...lines].join("\n"),
    html: `<div style="font-family:'Segoe UI',Tahoma,Arial,sans-serif;direction:rtl;text-align:right;padding:24px;color:#111827;">
      <p style="font-weight:600;">مرحباً ${escapeHtml(name)}،</p>
      ${lines.map((line) => `<p style="line-height:1.8;">${escapeHtml(line)}</p>`).join("")}
    </div>`,
  });
};
