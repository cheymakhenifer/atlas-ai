import { AGENTS, AGENT_ORDER } from '@/lib/agents';
import { navDotClassName } from '@/lib/format';
import {
  AGENT_ICONS,
  DashboardIcon,
  DocumentsIcon,
  IntegrationsIcon,
  SettingsIcon,
} from '@/components/layout/icons';
import { NavItem } from '@/components/layout/nav-item';
import { OrganisationSwitcher } from '@/components/layout/organisation-switcher';
import { SidebarFooter } from '@/components/layout/sidebar-footer';
import type { AgentRow } from '@/types';

interface SidebarProps {
  /** Agents de l'organisation active, tels que stockés en base. */
  agents: AgentRow[];
  /** Affiche l'accès à la console de plateforme. */
  isPlatformAdmin?: boolean;
}

/**
 * Barre latérale.
 *
 * L'ordre et la présentation viennent du registre `AGENT_ORDER` (source unique,
 * alignée sur le catalogue `agent_templates`). Le nom et le statut viennent de
 * Supabase. Un agent non encore installé reste visible avec son libellé de
 * repli et sans pastille : l'utilisateur voit l'équipe complète dès l'entrée.
 */
export function Sidebar({ agents, isPlatformAdmin = false }: SidebarProps) {
  const agentBySlug = new Map(agents.map((agent) => [agent.slug, agent]));

  const sidebarEntries = AGENT_ORDER.map((slug) => {
    const presentation = AGENTS[slug];
    const agent = agentBySlug.get(slug);

    return {
      key: slug,
      href: presentation.href,
      label: agent?.name ?? presentation.fallbackName,
      dotClassName: agent ? navDotClassName(agent.status) : undefined,
      Icon: AGENT_ICONS[slug],
    };
  });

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
        <NavItem href="/documents" icon={<DocumentsIcon />} label="Documents" />
        <NavItem href="/integrations" icon={<IntegrationsIcon />} label="Intégrations" />
        <NavItem href="/parametres" icon={<SettingsIcon />} label="Paramètres" />
        {isPlatformAdmin ? (
          <NavItem href="/admin" icon={<IntegrationsIcon />} label="Console Atlas" />
        ) : null}
      </div>

      <SidebarFooter />
    </aside>
  );
}
