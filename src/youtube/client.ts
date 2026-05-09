import path from "node:path";
import { fileURLToPath } from "node:url";
import grpc from "@grpc/grpc-js";
import protoLoader from "@grpc/proto-loader";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function createYouTubeGrpcClient() {
  const protoPath = path.join(__dirname, "stream_list.proto");

  const packageDefinition = protoLoader.loadSync(protoPath, {
    keepCase: false,
    longs: String,
    enums: String,
    defaults: true,
    oneofs: true
  });

  const proto = grpc.loadPackageDefinition(packageDefinition) as any;
  const Client = proto.youtube.api.v3.V3DataLiveChatMessageService;

  return new Client("youtube.googleapis.com:443", grpc.credentials.createSsl());
}
