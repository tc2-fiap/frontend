// Translation key of the "processed by" badge for a notification's source: the Lambda on AWS, the local Lambda (runner with
// a local SQS and DynamoDB) or notifications-api itself inside the cluster.
const LABEL_KEYS: Record<string, string> = {
  lambda: 'adminEvents.processedByLambda',
  'lambda-local': 'adminEvents.processedByLambdaLocal',
  local: 'adminEvents.processedByLocal',
};

export const processedByLabelKey = (source: string): string => LABEL_KEYS[source] ?? 'adminEvents.processedByLocal';
