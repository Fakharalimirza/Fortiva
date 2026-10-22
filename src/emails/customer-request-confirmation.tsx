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
import type { ServiceRequestData } from '@/app/[locale]/booking/request-actions';

interface CustomerRequestConfirmationEmailProps {
  data: ServiceRequestData;
}

const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://fortivaservice.com';

export default function CustomerRequestConfirmationEmail({ data }: CustomerRequestConfirmationEmailProps) {
  const previewText = `We received your request, ${data.name}.`;

  return (
    <Html>
      <Head />
      <Preview>{previewText}</Preview>
      <Tailwind>
        <Body className="bg-gray-100 my-auto mx-auto font-sans">
          <Container className="border border-solid border-gray-200 rounded my-10 mx-auto p-8 w-full max-w-2xl bg-white shadow-sm">
            <Section className="mt-4 text-center">
              <Text className="text-2xl font-bold m-0" style={{ color: '#047857', letterSpacing: '4px' }}>
                FORTIVA
              </Text>
              <Text className="text-gray-500 text-xs m-0">Documents Clearing Services</Text>
            </Section>

            <Heading className="text-black text-2xl font-bold text-center p-0 my-8 mx-0">
              Thanks, {data.name} — request received!
            </Heading>

            <Text className="text-black text-base leading-6">
              We have received your service request and our team will contact you shortly (usually within 4 working hours, Mon–Sat).
            </Text>

            <Section className="border border-solid border-gray-200 rounded-md p-6 my-8">
               <Heading as="h2" className="text-black text-xl font-semibold m-0">Request Summary</Heading>
               <Hr className="border border-solid border-gray-200 my-4 mx-0 w-full" />
               <Text className="text-black text-base leading-6 m-0"><strong>Service:</strong> {data.serviceLabel}</Text>
               {data.subServiceLabel && (
                 <Text className="text-black text-base leading-6 m-0"><strong>Sub-service:</strong> {data.subServiceLabel}</Text>
               )}
            </Section>

            <Section className="text-center mt-8 mb-8">
                <Button href={`${baseUrl}/contact`} className="rounded-md py-3 px-5 text-sm font-semibold no-underline text-center" style={{ backgroundColor: '#047857', color: '#ffffff' }}>
                    Contact Us
                </Button>
            </Section>

            <Text className="text-black text-base leading-6">
                If you have any questions, just reply to this email or reach us at <Link href="mailto:info@fortivaservice.com" className="text-blue-600 underline">info@fortivaservice.com</Link> or <Link href="https://wa.me/971501498991" className="text-blue-600 underline">WhatsApp</Link>.
            </Text>

            <Text className="text-black text-base leading-6">
                We look forward to serving you!
                <br />
                — The Fortiva Team
            </Text>

            <Hr className="border border-solid border-gray-200 my-8 mx-0 w-full" />

            <Text className="text-center text-gray-500 text-xs">
              © {new Date().getFullYear()} Fortiva Conveniencer Documents Clearing Services EST. All Rights Reserved.
            </Text>
          </Container>
        </Body>
      </Tailwind>
    </Html>
  );
}
