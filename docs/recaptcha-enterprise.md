# reCAPTCHA en ClinvetIA (Google Cloud Fraud Defense)

Integración actual recomendada por Google: clave **score-based** gestionada en un
proyecto de Google Cloud, script `enterprise.js` en el navegador,
`grecaptcha.enterprise.execute()` por acción y verificación en el servidor creando
un *assessment* en `recaptchaenterprise.googleapis.com`. Mientras no se confirme
que la clave está migrada a Google Cloud, el cliente conserva un fallback
transicional al script clásico `api.js` solo si `enterprise.js` falla; hay que
retirarlo tras confirmar la migración.

## 1) Google Cloud (antes de fusionar/desplegar)

1. En Google Cloud Console, usa (o crea) el proyecto de ClinvetIA y habilita la
   **reCAPTCHA Enterprise API** (`recaptchaenterprise.googleapis.com`).
2. Si la clave actual es clásica (creada en la antigua consola de reCAPTCHA),
   migrala al proyecto de Google Cloud desde esa consola o con **Upgrade key** en
   la pestaña Keys de Google Cloud. La migración no cambia la site key.
3. La clave debe ser de tipo **score-based** y tener permitidos los dominios
   `clinvetia.com`, `www.clinvetia.com`, el dominio preview de Vercel si se usa
   y `localhost` para desarrollo.
4. Crea una **API key** de servidor restringida a la API de reCAPTCHA Enterprise
   (restricción de API; nunca la expongas en el cliente).
5. Facturación: las primeras 10.000 evaluaciones mensuales son gratuitas; para
   seguir creando assessments por encima de ese límite hay que tener la
   facturación habilitada en el proyecto.

## 2) Variables de entorno (Vercel y local)

- `NEXT_PUBLIC_RECAPTCHA_SITE_KEY` — ID de la clave score-based.
- `RECAPTCHA_ENTERPRISE_PROJECT_ID` — ID del proyecto de Google Cloud.
- `RECAPTCHA_ENTERPRISE_API_KEY` — API key restringida de servidor.

Transicional, solo si faltan las variables Enterprise:

- `RECAPTCHA_SECRET_KEY` — verificación clásica `siteverify`. Cuando las tres
  variables Enterprise estén confirmadas en producción, retira esta variable.

Ninguna clave va en el repositorio.

## 3) Acciones y umbrales

| Acción | Dónde | Umbral mínimo |
| --- | --- | --- |
| `admin_login` | Login del panel (incluida la demo) | 0,5 |
| `password_reset` | «He olvidado mi contraseña» | 0,5 |
| `session_create` | Chat / calculadora ROI | 0,45 |
| `booking_create` | Reserva de demo | 0,45 |
| `contact_submit` | Formulario de contacto | 0,45 |

El servidor envía `expectedAction`, IP y `userAgent` en el assessment, exige que
la acción del token coincida exactamente y que el score alcance el umbral.
Ajusta los umbrales con el tráfico real que muestra la consola de Google Cloud
antes de endurecerlos.

Si la API de assessments falla (red, cuota o error HTTP) la verificación
**falla cerrada**: no se rebaja a la verificación clásica.

## 4) Anotaciones de login

Tras comprobar la contraseña del panel, el assessment se anota como
`LEGITIMATE` + `CORRECT_PASSWORD` si el acceso es correcto, o con la razón
`INCORRECT_PASSWORD` si no lo es, como recomienda Google para mejorar la
detección de ataques a cuentas. Un fallo al anotar nunca bloquea el login.

## 5) Desarrollo local

En `localhost`/`127.0.0.1` fuera de producción se usa un token de bypass de
desarrollo; en producción no existe bypass.

## 6) Diagnóstico del «Server error» del login (2026-12-20)

El login devolvía `Server error` (500) también con token reCAPTCHA falso, mientras
`/api/contact` con token falso devolvía 400 `invalid-input-response`: la
verificación reCAPTCHA en servidor respondía y el fallo estaba al tocar la base
de datos. La base de datos de ClinvetIA es **MongoDB** (`MONGODB_URI`, Mongoose),
no Supabase. Revisa en Vercel que `MONGODB_URI` existe en Production, es una URI
`mongodb+srv://` válida y que el clúster acepta conexiones desde Vercel
(network access) y no está pausado. `GET /api/health` indica sin exponer
secretos si la base de datos está configurada/conectada y si reCAPTCHA está
configurado. La auditoría de login es best-effort: un fallo de auditoría ya no
convierte un rechazo de reCAPTCHA o de credenciales en un 500.

La recuperación de contraseña ya no depende de un authserver externo: el enlace
del login llama a `POST /api/admin/auth/forgot-password`, que responde siempre
con un mensaje genérico, crea un token de un solo uso (24 h, máximo uno cada
15 minutos por usuario) y envía el correo con Brevo reutilizando la página de
confirmación existente. La cuenta demo está excluida. Para que el correo salga
hacen falta `BREVO_API_KEY` y `BREVO_SENDER_EMAIL` en Vercel (y
`NEXT_PUBLIC_APP_URL` con el dominio público); `GET /api/health` indica si el
correo está configurado. Las variables `AUTHSERVER_URL` /
`AUTHSERVER_FORGOT_PASSWORD_URL` solo se usan si se quiere redirigir el enlace
antiguo (GET) a un authserver externo.
