import { Octokit } from 'octokit'

/**
 * Pure GitHub push helper (Net-new: GitHub push, commit 2).
 *
 * The strategy is one bulk commit using the git data API rather than the
 * "contents" API one-file-at-a-time. A typical Z-Level project is ~70
 * files (configs + components + 64 frames + a video), and one-file-at-a-
 * time would take 3+ minutes. With bulk commits it's three API calls plus
 * one createBlob per file in parallel — usually under 10 seconds.
 *
 * Repo is created with auto_init=true so we have a known initial tree to
 * parent off of. The single commit we then push replaces the auto-init
 * README and adds all of the project files.
 */

export type PushableFile = {
  path: string
  content: string | Buffer  // string → utf-8 text, Buffer → binary
}

export type CreateRepoResult = {
  htmlUrl: string
  cloneUrl: string
  defaultBranch: string
  owner: string
  name: string
}

export async function createRepo(
  token: string,
  opts: { name: string; description?: string; isPrivate: boolean },
): Promise<CreateRepoResult> {
  const oct = new Octokit({ auth: token })
  const { data } = await oct.rest.repos.createForAuthenticatedUser({
    name: opts.name,
    description: opts.description?.slice(0, 350),
    private: opts.isPrivate,
    auto_init: true,
    has_issues: false,
    has_projects: false,
    has_wiki: false,
  })
  return {
    htmlUrl: data.html_url,
    cloneUrl: data.clone_url,
    defaultBranch: data.default_branch,
    owner: data.owner.login,
    name: data.name,
  }
}

/**
 * Push `files` as a single commit on top of the repo's current default
 * branch. Returns the commit sha so the UI can render a link to the
 * commit page.
 *
 * Throws an Error whose message is the GitHub-reported reason on failure
 * (404 — no such repo, 401 — token bad, 422 — file too large, etc.).
 */
export async function pushFiles(
  token: string,
  repo: { owner: string; name: string; branch: string },
  files: PushableFile[],
  message: string,
): Promise<{ commitSha: string }> {
  if (!files.length) throw new Error('Nothing to push')
  const oct = new Octokit({ auth: token })
  const { owner, name, branch } = repo

  // 1. Look up the branch head + its tree (parent for our commit).
  const ref = await oct.rest.git.getRef({ owner, repo: name, ref: `heads/${branch}` })
  const parentSha = ref.data.object.sha
  const parentCommit = await oct.rest.git.getCommit({ owner, repo: name, commit_sha: parentSha })

  // 2. Upload every file as a blob. Parallel — GitHub's rate limit allows it.
  const tree = await Promise.all(
    files.map(async (f) => {
      const isBuf = Buffer.isBuffer(f.content)
      const { data } = await oct.rest.git.createBlob({
        owner,
        repo: name,
        content: isBuf ? (f.content as Buffer).toString('base64') : (f.content as string),
        encoding: isBuf ? 'base64' : 'utf-8',
      })
      return { path: f.path, sha: data.sha, mode: '100644' as const, type: 'blob' as const }
    }),
  )

  // 3. Create a tree based on the parent's tree, with our files added/overwriting.
  const { data: newTree } = await oct.rest.git.createTree({
    owner,
    repo: name,
    tree,
    base_tree: parentCommit.data.tree.sha,
  })

  // 4. Commit pointing at the new tree.
  const { data: commit } = await oct.rest.git.createCommit({
    owner,
    repo: name,
    message,
    tree: newTree.sha,
    parents: [parentSha],
  })

  // 5. Fast-forward the branch.
  await oct.rest.git.updateRef({
    owner,
    repo: name,
    ref: `heads/${branch}`,
    sha: commit.sha,
  })

  return { commitSha: commit.sha }
}
