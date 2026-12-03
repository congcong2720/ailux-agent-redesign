import type { UserResource } from "@/contexts/ProjectContext";

export const skillVersion = (resource: UserResource) => resource.version ?? 1;
export const skillIdentity = (resource: UserResource) => resource.skillId ?? resource.id;
export function latestPersonalResources(resources: UserResource[]) {
  const latest = new Map<string, UserResource>();
  for (const resource of resources.filter(r => r.owner === "mine" || r.imported)) {
    const key = resource.imported ? resource.id : skillIdentity(resource);
    const previous = latest.get(key);
    if (!previous || skillVersion(resource) > skillVersion(previous)) latest.set(key, resource);
  }
  return Array.from(latest.values());
}
export function importedSourceAvailable(resource: UserResource, resources: UserResource[]) {
  if (!resource.imported) return resource.owner === "mine";
  const source = resources.find(r => r.id === resource.sourceResourceId);
  return !!source && (source.permission === "public" || source.permission === "shared");
}
export function prepareSkillVersion(request: string, resource: UserResource) {
  // An explicit replacement is user-authored content. Other requests require the Agent service.
  const replacement = request.match(/(?:新内容|修改后的内容|替换为|new content)\s*[：:]\s*([\s\S]+)$/i)?.[1]?.trim();
  return replacement ? { name: resource.name, description: resource.description, content: replacement } : null;
}


export const displaySkillVersion = (resource: UserResource) => resource.versionLabel ?? String(resource.version ?? 1);
export function normalizeVersionLabel(value: string) {
  const label = value.trim().replace(/^v/i, "");
  if (!/^(0|[1-9]\d{0,5})(?:\.(0|[1-9]\d{0,5})){0,2}$/.test(label)) throw new Error("版本号请填写 1、1.0 或 1.0.0 等数字格式。");
  return label;
}
export function compareVersionLabels(a: string, b: string) {
  const left = normalizeVersionLabel(a).split(".").map(Number), right = normalizeVersionLabel(b).split(".").map(Number);
  for (let i = 0; i < 3; i++) { const delta = (left[i] ?? 0) - (right[i] ?? 0); if (delta) return delta; }
  return 0;
}
export function suggestNextVersion(resource: UserResource) {
  const parts = displaySkillVersion(resource).split(".").map(Number);
  parts[parts.length - 1]++;
  return parts.join(".");
}
