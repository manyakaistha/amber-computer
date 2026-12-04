import { PRODUCT_NAME } from "../brand";
import { ConnectionsPanel } from "../panels/Inboxes";
import { Onboarding } from "../panels/Onboarding";
import { Icon } from "../shell/Icon";
import "./settings.css";

export type SettingsSection = "connections" | "setup";
export const SETTINGS_SECTIONS: SettingsSection[] = ["connections", "setup"];

const SECTIONS: { id: SettingsSection; label: string; icon: string; hint: string }[] = [
  { id: "connections", label: "Connections", icon: "connect", hint: "Services Tern uses" },
  { id: "setup", label: "Workspace setup", icon: "settings", hint: "Project and sample data" },
];

export function Settings({
  section,
  onSection,
  onJobCreated,
  project,
  setProject,
}: {
  section: SettingsSection;
  onSection: (section: SettingsSection) => void;
  onJobCreated: (jobId: string) => void;
  project: string;
  setProject: (project: string) => void;
}) {
  return (
    <>
      <div className="page-heading">
        <h1 tabIndex={-1}>Settings</h1>
      </div>
      <div className="settings-layout">
        <nav className="settings-sections" aria-label="Settings sections">
          {SECTIONS.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-current={section === item.id ? "page" : undefined}
              onClick={() => onSection(item.id)}
            >
              <Icon name={item.icon} />
              <span>
                {item.label}
                <small>{item.hint}</small>
              </span>
            </button>
          ))}
        </nav>
        <div className="settings-body">
          {section === "connections" && (
            <section aria-labelledby="settings-connections">
              <h2 id="settings-connections" className="settings-title">Connections</h2>
              <p className="settings-intro">
                Connections are the outside services {PRODUCT_NAME} reads from and works in for you, such as your work
                email, project tracker, and supplier or document systems, and whether each one is connected.
              </p>
              <ConnectionsPanel />
            </section>
          )}
          {section === "setup" && (
            <section aria-labelledby="settings-setup">
              <h2 id="settings-setup" className="settings-title">Workspace setup</h2>
              <Onboarding onJobCreated={onJobCreated} project={project} setProject={setProject} />
            </section>
          )}
        </div>
      </div>
    </>
  );
}
