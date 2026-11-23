// @ts-nocheck
/**
 * Agent skill registry.
 *
 * Every entry points at a real, public repository or an MCP server you can run.
 * Nothing here claims to be installed: `installed` is only true when the user has
 * added that MCP server to the workspace, and the UI shows the honest state.
 */

export interface Skill {
  id: string;
  name: string;
  repo: string;
  category: "framework" | "mcp" | "examples" | "production" | "skills";
  what: string;
  /** Real command or install line, safe to copy. */
  run?: string;
  lang?: "python" | "typescript" | "any";
}

export const SKILLS: Skill[] = [
  {
    id: "openai-agents-python",
    name: "OpenAI Agents SDK (Python)",
    repo: "https://github.com/openai/openai-agents-python",
    category: "framework",
    what: "Handoffs, guardrails, sessions and tracing for multi-agent Python services.",
    run: "pip install openai-agents",
    lang: "python",
  },
  {
    id: "openai-agents-js",
    name: "OpenAI Agents SDK (TypeScript)",
    repo: "https://github.com/openai/openai-agents-js",
    category: "framework",
    what: "The same agent primitives in TypeScript — fits this TanStack app directly.",
    run: "npm i @openai/agents",
    lang: "typescript",
  },
  {
    id: "mcp-servers",
    name: "MCP reference servers",
    repo: "https://github.com/modelcontextprotocol/servers",
    category: "mcp",
    what: "Filesystem, git, fetch, memory and time servers maintained by the MCP project.",
    run: "npx -y @modelcontextprotocol/server-filesystem /path/to/folder",
    lang: "any",
  },
  {
    id: "awesome-mcp",
    name: "Awesome MCP servers",
    repo: "https://github.com/mcpHQ/awesome-mcp-servers",
    category: "mcp",
    what: "Catalogue of community MCP servers — pick one, paste its command in Connections.",
    lang: "any",
  },
  {
    id: "awesome-llm-apps",
    name: "Awesome LLM apps",
    repo: "https://github.com/Shubhamsaboo/awesome-llm-apps",
    category: "examples",
    what: "Working RAG, agent and tool-use apps to borrow patterns from.",
    lang: "any",
  },
  {
    id: "agents-towards-production",
    name: "Agents towards production",
    repo: "https://github.com/NirDiamant/agents-towards-production",
    category: "production",
    what: "Deployment, evaluation and observability patterns for agents that ship.",
    lang: "python",
  },
  {
    id: "awesome-agent-skills",
    name: "Awesome agent skills",
    repo: "https://github.com/open-agent-craft/awesome-agent-skills",
    category: "skills",
    what: "Reusable skill packages — the same shape as this workspace's tool set.",
    lang: "any",
  },
];

export const CATEGORY_LABEL: Record<Skill["category"], string> = {
  framework: "Agent frameworks",
  mcp: "MCP servers",
  examples: "Reference apps",
  production: "Production guides",
  skills: "Skill packs",
};

/** Copy-paste MCP starters that actually run today. */
export const MCP_STARTERS = [
  { name: "Filesystem", command: "npx -y @modelcontextprotocol/server-filesystem ~/Documents", note: "Read and search local folders" },
  { name: "Git", command: "uvx mcp-server-git --repository ~/code/project", note: "Commits, diffs, branches" },
  { name: "Fetch", command: "uvx mcp-server-fetch", note: "Fetch a URL and convert it to clean text" },
  { name: "Memory", command: "npx -y @modelcontextprotocol/server-memory", note: "Persistent notes the agent can recall" },
  { name: "Time", command: "uvx mcp-server-time", note: "Timezones and current time" },
];

/** Compact prompt block so agents know which capabilities exist in this workspace. */
export function skillsPrompt(): string {
  const lines = SKILLS.map((s) => `- ${s.name} (${s.category}): ${s.what} — ${s.repo}`);
  return `## Skills available in this workspace\n${lines.join("\n")}\n\nMCP starters you can suggest:\n${MCP_STARTERS.map((m) => `- ${m.name}: ${m.command}`).join("\n")}`;
}
