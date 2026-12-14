import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Link,
  Preview,
  Section,
  Text,
  Tailwind,
} from '@react-email/components';

// Generic "your request has an update" notification (Phase 9). Deliberately
// free of internal data: only what the customer may already see on /track.
// Localisation and richer templates can replace this later without touching
// the service layer — the trigger contract stays the same.

export interface ServiceRequestUpdateEmailProps {
  name: string;
  reference: string;
  service: string;
  status: string;
  stage: string;
  /** Latest customer-visible message, when the update was a comment. */
  message?: string;
  /** Set when Fortiva is waiting on the customer. */
  actionType?: 'reply' | 'upload' | null;
  locale?: string;
}

const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://fortivaservice.com';

export default function ServiceRequestUpdateEmail({
  name,
  reference,
  service,
  status,
  stage,
  message,
  actionType,
  locale = 'en',
}: ServiceRequestUpdateEmailProps) {
  const previewText = `Update on your request ${reference}`;
  const trackUrl = `${baseUrl}/${locale}/track?ref=${encodeURIComponent(reference)}`;

  return (
    <Html>
      <Head />
      <Preview>{previewText}</Preview>
      <Tailwind>
        <Body className="bg-gray-100 my-auto mx-auto font-sans">
          <Container className="border border-solid border-gray-200 rounded my-10 mx-auto p-8 w-full max-w-2xl bg-white shadow-sm">
            <Section className="mt-4 text-center">
              <Text
                className="text-2xl font-bold m-0"
                style={{ color: '#0F1F3D', letterSpacing: '4px' }}
              >
                FORTIVA
              </Text>
              <Text className="text-gray-500 text-xs m-0">Documents Clearing Services</Text>
            </Section>

            <Heading className="text-black text-2xl font-bold text-center p-0 my-8 mx-0">
              Your request has an update
            </Heading>

            <Text className="text-black text-base leading-6">Hello {name},</Text>
            <Text className="text-black text-base leading-6">
              There is a new update on your service request. You can see the full progress and
              messages on our tracking page at any time.
            </Text>

            <Section className="border border-solid border-gray-200 rounded-md p-6 my-8">
              <Heading as="h2" className="text-black text-xl font-semibold m-0">
                Request summary
              </Heading>
              <Hr className="border border-solid border-gray-200 my-4 mx-0 w-full" />
              <Text className="text-black text-base leading-6 m-0">
                <strong>Reference:</strong> {reference}
              </Text>
              <Text className="text-black text-base leading-6 m-0">
                <strong>Service:</strong> {service}
              </Text>
              <Text className="text-black text-base leading-6 m-0">
                <strong>Status:</strong> {status}
              </Text>
              <Text className="text-black text-base leading-6 m-0">
                <strong>Stage:</strong> {stage}
              </Text>
              {message ? (
                <Text className="text-black text-base leading-6 mt-4"><strong>Latest message:</strong> {message}</Text>
              ) : null}
              {actionType ? (
                <Text className="text-black text-base leading-6 mt-2">
                  <strong>
                    Action needed: please {actionType === 'upload' ? 'upload the requested documents' : 'send us a reply'}
                  </strong>{' '}
                  on the tracking page.
                </Text>
              ) : null}
            </Section>

            <Section className="text-center mt-8 mb-8">
              <Button
                href={trackUrl}
                className="rounded-md py-3 px-5 text-sm font-semibold no-underline text-center"
                style={{ backgroundColor: '#0F1F3D', color: '#F3E3C3' }}
              >
                Track your request
              </Button>
            </Section>

            <Text className="text-black text-base leading-6">
              You will need the last 4 digits of the phone number on this request to view messages.
            </Text>

            <Text className="text-black text-base leading-6">
              If you have any questions, just reply to this email or reach us at{' '}
              <Link href="mailto:info@fortivaservice.com" className="text-blue-600 underline">
                info@fortivaservice.com
              </Link>{' '}
              or{' '}
              <Link href="https://wa.me/971501498991" className="text-blue-600 underline">
                WhatsApp
              </Link>
              .
            </Text>

            <Text className="text-black text-base leading-6">
              — The Fortiva Team
            </Text>

            <Hr className="border border-solid border-gray-200 my-8 mx-0 w-full" />

            <Text className="text-center text-gray-500 text-xs">
              © {new Date().getFullYear()} Fortiva Conveniencer Documents Clearing Services EST. All
              Rights Reserved.
            </Text>
          </Container>
        </Body>
      </Tailwind>
    </Html>
  );
}
