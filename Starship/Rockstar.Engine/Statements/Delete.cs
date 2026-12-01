using System.Text;
using Rockstar.Engine.Expressions;

namespace Rockstar.Engine.Statements;

public class Delete(Variable variable) : Statement {
	public Variable Variable => variable;
	public override StringBuilder Print(StringBuilder sb, string prefix) {
		sb.AppendLine(prefix + "delete:");
		return variable.Print(sb, prefix + INDENT);
	}
}
