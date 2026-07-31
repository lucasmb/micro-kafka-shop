import { Kafka, Consumer } from "kafkajs";

export const createConsumer = (kafka: Kafka, groupId: string) => {
  // 1. Obtener y parsear el sessionTimeout de forma segura
  const sessionTimeout = Number(process.env.KAFKA_SESSION_TIMEOUT) || 30000;

  // 2. Forzar que el heartbeat sea exactamente un tercio (o usar el del env si está bien calculado)
  const heartbeatInterval = process.env.KAFKA_HEARTBEAT_INTERVAL
    ? Number(process.env.KAFKA_HEARTBEAT_INTERVAL)
    : Math.floor(sessionTimeout / 3);

  // 3. Validar de emergencia para evitar el crash de KafkaJS si fallan las variables
  if (heartbeatInterval >= sessionTimeout) {
    throw new Error(
      `Configuración Inválida: heartbeatInterval (${heartbeatInterval}) debe ser menor que sessionTimeout (${sessionTimeout})`,
    );
  }
  const consumer: Consumer = kafka.consumer({
    groupId,
    sessionTimeout,
    heartbeatInterval,
  });

  const connect = async () => {
    await consumer.connect();
    console.log("Kafka consumer connected:", groupId);
  };

  const handlers = new Map<string, (message: any) => Promise<void>>();

  const subscribe = async (
    topic: string,
    handler: (message: any) => Promise<void>,
  ) => {
    await consumer.subscribe({
      topic,
      fromBeginning: true,
    });
    handlers.set(topic, handler);
  };

  const run = async () => {
    await consumer.run({
      eachMessage: async ({ topic, message }) => {
        const handler = handlers.get(topic);
        if (!handler) return;

        try {
          const value = message.value?.toString();

          if (value) {
            await handler(JSON.parse(value));
          }
        } catch (error) {
          console.error("Error consuming message:", error);
        }
      },
    });
  };

  const disconnect = async () => {
    await consumer.disconnect();
  };

  return { connect, subscribe, run, disconnect };
};
