import { getAgentPresentation } from '@/lib/agents';
import { navDotClassName } from '@/lib/format';
import { AGENT_ICONS, DashboardIcon, IntegrationsIcon, SettingsIcon } from '@/components/layout/icons';
import { NavItem } from '@/components/layout/nav-item';
import { OrganisationSwitcher } from '@/components/layout/organisation-switcher';
import { SidebarFooter } from '@/components/layout/sidebar-footer';
import type { AgentRow, AgentSlug } from '@/types';

interface SidebarProps {
  /** Agents de l'organisation active, tels que stockés en base. */
  agents: AgentRow[];
}

/**
 * Barre latérale. La liste des agents vient de Supabase : une organisation qui
 * n'a pas activé un agent ne le voit pas apparaître.
 */
export function Sidebar({ agents }: SidebarProps) {
  const requiredModules: AgentSlug[] = [
    'ceo',
    'juridique',
    'commercial',
    'marketing',
    'assistant',
    'commandes',
  ];

  const sidebarEntries = [
    ...requiredModules.map((slug) => {
      const presentation = getAgentPresentation(slug)!;
      const agent = agents.find((entry) => entry.slug === slug);
      return {
        key: slug,
        href: presentation.href,
        label: agent?.name ?? presentation.fallbackName,
        dotClassName: agent ? navDotClassName(agent.status) : undefined,
        Icon: AGENT_ICONS[presentation.slug as AgentSlug],
      };
    }),
    ...agents
      .filter(
        (agent) =>
          getAgentPresentation(agent.slug) !== null &&
          !requiredModules.includes(agent.slug as AgentSlug),
      )
      .map((agent) => {
        const presentation = getAgentPresentation(agent.slug)!;
        return {
          key: agent.id,
          href: presentation.href,
          label: agent.name,
          dotClassName: navDotClassName(agent.status),
          Icon: AGENT_ICONS[presentation.slug as AgentSlug],
        };
      }),
  ];

  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-mark" />
        <div>
          <div className="brand-name">Atlas AI</div>
          <div className="brand-sub">Operating System IA</div>
        </div>
      </div>

      <OrganisationSwitcher />

      <div className="nav-group">
        <NavItem href="/dashboard" icon={<DashboardIcon />} label="Vue d'ensemble" />
      </div>

      <div className="nav-group">
        <div className="nav-label">Agents IA</div>
        {sidebarEntries.map(({ key, href, label, dotClassName, Icon }) => (
          <NavItem
            key={key}
            href={href}
            icon={<Icon />}
            label={label}
            dotClassName={dotClassName}
          />
        ))}
      </div>

      <div className="nav-group">
        <div className="nav-label">Système</div>
        <NavItem href="/integrations" icon={<IntegrationsIcon />} label="Intégrations" />
        <NavItem href="/parametres" icon={<SettingsIcon />} label="Paramètres" />
      </div>

      <SidebarFooter />
    </aside>
  );
}
