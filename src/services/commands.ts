export interface CommandDefinition {
  id: string;
  title: string;
  category?: string;
  shortcut?: string;
  keywords?: string;
  run: () => void | Promise<void>;
}

class CommandService {
  private commands = new Map<string, CommandDefinition>();

  register(command: CommandDefinition): () => void {
    this.commands.set(command.id, command);
    return () => {
      if (this.commands.get(command.id) === command) {
        this.commands.delete(command.id);
      }
    };
  }

  registerMany(commands: CommandDefinition[]): () => void {
    const disposers = commands.map((c) => this.register(c));
    return () => disposers.forEach((d) => d());
  }

  getAll(): CommandDefinition[] {
    return Array.from(this.commands.values()).sort((a, b) => {
      const cat = (a.category || '').localeCompare(b.category || '');
      return cat !== 0 ? cat : a.title.localeCompare(b.title);
    });
  }

  async execute(id: string): Promise<boolean> {
    const command = this.commands.get(id);
    if (!command) return false;
    try {
      await command.run();
      return true;
    } catch (err) {
      console.error(`Command "${id}" failed:`, err);
      return false;
    }
  }
}

export const commandService = new CommandService();
