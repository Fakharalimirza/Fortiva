import {getRequestConfig, type RequestConfig} from 'next-intl/server';
import {notFound} from 'next/navigation';
import enMessages from '../messages/en.json';
import arMessages from '../messages/ar.json';

export default getRequestConfig(async ({requestLocale}) => {
  // `requestLocale` resolves from the `unstable_setRequestLocale` cache first
  // (called in the root layout and every server page that reads translations),
  // then falls back to the middleware header. Without either there is no locale
  // for this request -> 404, matching next-intl's documented behaviour.
  const locale = await requestLocale;
  if (!locale || !['en', 'ar'].includes(locale)) {
    notFound();
  }

  const messages = (locale === 'ar' ? arMessages : enMessages) as unknown as RequestConfig['messages'];
  const config: RequestConfig = {
    locale,
    messages,
  };

  return config;
});
