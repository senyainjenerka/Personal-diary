const nodemailer = require('nodemailer');

const verificationMessage = (code) => ({
  subject: 'Подтверждение электронной почты',
  text: `Код подтверждения: ${code}. Он действует 15 минут.`,
  html: `<p>Код подтверждения:</p><p style="font-size:24px;font-weight:bold;letter-spacing:4px">${code}</p><p>Код действует 15 минут.</p>`
});

let etherealTransport;

async function getEtherealTransport() {
  if (!etherealTransport) {
    etherealTransport = nodemailer.createTestAccount().then((account) => ({
      transporter: nodemailer.createTransport({
        host: 'smtp.ethereal.email',
        port: 587,
        secure: false,
        auth: { user: account.user, pass: account.pass }
      }),
      from: account.user
    }));
  }
  return etherealTransport;
}

async function sendVerificationEmail(email, code) {
  const smtp = {
    host: process.env.SMTP_HOST,
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS
  };
  const configuredValues = Object.values(smtp).filter(Boolean).length;
  if (configuredValues > 0 && configuredValues < 3) {
    throw new Error('SMTP_HOST, SMTP_USER and SMTP_PASS must be configured together');
  }

  const usesEthereal = configuredValues === 0;
  let transportConfig;
  if (usesEthereal) {
    transportConfig = await getEtherealTransport();
  } else {
    const port = Number.parseInt(process.env.SMTP_PORT || '465', 10);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      throw new Error('SMTP_PORT must be a valid port number');
    }
    transportConfig = {
      transporter: nodemailer.createTransport({
        host: smtp.host,
        port,
        secure: port === 465,
        auth: { user: smtp.user, pass: smtp.pass }
      }),
      from: process.env.SMTP_FROM || smtp.user
    };
  }

  const message = verificationMessage(code);
  const info = await transportConfig.transporter.sendMail({
    from: process.env.SMTP_FROM || transportConfig.from,
    to: email,
    ...message
  });

  if (usesEthereal) {
    console.info(`Email verification code for ${email}: ${code}. Preview: ${nodemailer.getTestMessageUrl(info)}`);
  }
}

module.exports = { sendVerificationEmail };
