import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { AwsClient } from 'aws4fetch';

// مقدار یک متغیر را از بخش vars فایل wrangler.toml می‌خواند
function readTomlVariable(tomlText, variableName) {
  const matchResult = tomlText.match(
    new RegExp(`^${variableName}\\s*=\\s*"([^"]*)"`, 'm'),
  );
  if (!matchResult) {
    throw new Error(`متغیر ${variableName} در wrangler.toml پیدا نشد.`);
  }
  return matchResult[1];
}

// مقدار یک کلید محرمانه را از فایل .dev.vars می‌خواند
function readDevVariable(devVarsText, variableName) {
  const matchResult = devVarsText.match(new RegExp(`^${variableName}=(.+)$`, 'm'));
  if (!matchResult) {
    throw new Error(`متغیر ${variableName} در .dev.vars پیدا نشد.`);
  }
  return matchResult[1].trim();
}

const wranglerTomlText = readFileSync('wrangler.toml', 'utf8');
const devVarsText = readFileSync('.dev.vars', 'utf8');

const storageEndpoint = readTomlVariable(wranglerTomlText, 'STORAGE_ENDPOINT');
const storageRegion = readTomlVariable(wranglerTomlText, 'STORAGE_REGION');
const storageBucketName = readTomlVariable(wranglerTomlText, 'STORAGE_BUCKET_NAME');
const allowedOriginList = readTomlVariable(wranglerTomlText, 'ALLOWED_ORIGIN')
  .split(',')
  .map((allowedOrigin) => allowedOrigin.trim())
  .filter((allowedOrigin) => allowedOrigin.length > 0);

const corsConfigurationXml =
  '<CORSConfiguration><CORSRule>' +
  allowedOriginList
    .map((allowedOrigin) => `<AllowedOrigin>${allowedOrigin}</AllowedOrigin>`)
    .join('') +
  '<AllowedMethod>PUT</AllowedMethod>' +
  '<AllowedMethod>POST</AllowedMethod>' +
  '<AllowedMethod>DELETE</AllowedMethod>' +
  '<AllowedMethod>GET</AllowedMethod>' +
  '<AllowedMethod>HEAD</AllowedMethod>' +
  '<AllowedHeader>*</AllowedHeader>' +
  '<ExposeHeader>ETag</ExposeHeader>' +
  '<MaxAgeSeconds>3000</MaxAgeSeconds>' +
  '</CORSRule></CORSConfiguration>';

const storageClient = new AwsClient({
  accessKeyId: readDevVariable(devVarsText, 'STORAGE_ACCESS_KEY'),
  secretAccessKey: readDevVariable(devVarsText, 'STORAGE_SECRET_KEY'),
  service: 's3',
  region: storageRegion,
});

console.log('آدرس‌های مجاز:', allowedOriginList.join(', '));

const corsResponse = await storageClient.fetch(
  `${storageEndpoint}/${storageBucketName}?cors`,
  {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/xml',
      // S3 برای تنظیم CORS هش MD5 بدنه را لازم دارد
      'Content-MD5': createHash('md5').update(corsConfigurationXml).digest('base64'),
    },
    body: corsConfigurationXml,
  },
);

console.log('وضعیت پاسخ:', corsResponse.status);
console.log(await corsResponse.text());