import { Kafka } from "kafkajs";
export const createKafkaClient = (service: string) => {
  const kafka = new Kafka({
    clientId: service,
    brokers: ["localhost:9094", "localhost:9095", "localhost:9096"],
    // Forzar la conversión a tipo numérico con un fallback seguro:
    connectionTimeout: Number(process.env.KAFKA_CONNECTION_TIMEOUT) || 3000,
    requestTimeout: Number(process.env.KAFKA_REQUEST_TIMEOUT) || 25000,
  });

  return kafka;
};
