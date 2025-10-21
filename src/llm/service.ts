import Anthropic from '@anthropic-ai/sdk';
import { ExtractionResult } from '../types';

export class LLMService {
  private anthropic: Anthropic;

  constructor(apiKey?: string) {
    this.anthropic = new Anthropic({
      apiKey: apiKey || process.env.ANTHROPIC_API_KEY
    });
  }

  async extractIntent(
    message: string,
    availableServers: Array<{ id: number; name: string; tools?: any[] }>
  ): Promise<ExtractionResult> {
    const serverInfo = availableServers
      .map(s => {
        const toolsList = s.tools?.map(t => `  - ${t.name}: ${t.description || 'No description'}`).join('\n') || '';
        return `${s.name} (ID: ${s.id}):\n${toolsList || '  No tools available'}`;
      })
      .join('\n\n');

    const prompt = `You are an intelligent assistant that analyzes user messages and determines if they need to call tools from MCP servers.

Available MCP Servers and their tools:
${serverInfo}

User message: "${message}"

Analyze this message and determine:
1. The user's intent
2. If it requires calling an MCP tool, which server and tool
3. What parameters should be passed to the tool
4. Your confidence level (0-1)

Respond in this exact JSON format:
{
  "intent": "brief description of what user wants",
  "mcpServer": "server name if applicable, otherwise null",
  "toolName": "tool name if applicable, otherwise null",
  "parameters": {"key": "value"} or null,
  "confidence": 0.95
}

If the message is just conversation or doesn't require a tool, set mcpServer and toolName to null.`;

    try {
      const response = await this.anthropic.messages.create({
        model: 'claude-3-5-sonnet-20241022',
        max_tokens: 1024,
        messages: [
          {
            role: 'user',
            content: prompt
          }
        ]
      });

      const content = response.content[0];
      if (content.type === 'text') {
        // Extract JSON from the response
        const jsonMatch = content.text.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const extracted = JSON.parse(jsonMatch[0]);
          return {
            intent: extracted.intent || 'unknown',
            mcpServer: extracted.mcpServer,
            toolName: extracted.toolName,
            parameters: extracted.parameters || {},
            confidence: extracted.confidence || 0.5
          };
        }
      }

      // Fallback if parsing fails
      return {
        intent: 'conversation',
        confidence: 0.5
      };
    } catch (error) {
      console.error('LLM extraction error:', error);
      throw error;
    }
  }

  async generateResponse(
    userMessage: string,
    toolResult?: any,
    context?: string
  ): Promise<string> {
    let prompt = `User message: ${userMessage}\n\n`;

    if (toolResult) {
      prompt += `Tool execution result: ${JSON.stringify(toolResult, null, 2)}\n\n`;
    }

    if (context) {
      prompt += `Additional context: ${context}\n\n`;
    }

    prompt += `Please provide a helpful, conversational response to the user based on the above information.`;

    try {
      const response = await this.anthropic.messages.create({
        model: 'claude-3-5-sonnet-20241022',
        max_tokens: 2048,
        messages: [
          {
            role: 'user',
            content: prompt
          }
        ]
      });

      const content = response.content[0];
      if (content.type === 'text') {
        return content.text;
      }

      return 'I processed your request, but encountered an issue generating a response.';
    } catch (error) {
      console.error('LLM response generation error:', error);
      throw error;
    }
  }
}
