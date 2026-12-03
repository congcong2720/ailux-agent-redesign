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
