/* worktree-resume-origin's site: the cwd argument of the host's own launch,
   in its launch_claude case - taken by name, beside the resume it goes with. */
export default {
    host: {
        cwd(t) {
            const c = t.one(t.cases('launch_claude'), 'case "launch_claude"');
            const call = t.one(t.calls('this.launchClaude', c), 'its this.launchClaude call');
            const cwd = t.one(call.arguments.filter((a) => a.type === 'MemberExpression' && !a.computed &&
                a.property.name === 'cwd'), 'the cwd argument');
            const m = t.name(cwd.object);
            if (!call.arguments.some((a) => t.isPath(a, `${m}.resume`))) t.miss('no resume argument beside the cwd');
            return { m, cwd: t.replace(cwd) };
        },
    },
};
