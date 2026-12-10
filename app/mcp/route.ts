import { handleMcp } from "@/lib/server";
export const dynamic = "force-dynamic";
export const POST = handleMcp;
export async function GET() {
  return Response.json({
    name: "Daybreak",
    description:
      "Use an MCP client to connect to this endpoint. Your private tools require sign-in.",
  });
}
