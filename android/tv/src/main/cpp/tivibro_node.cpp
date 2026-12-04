// Starts Node (nodejs-mobile's libnode.so) with the helper's script, for HelperService.kt (NodeRunner.start).
// Node runs until the helper ends and can start only once per process, which is why the helper has a process of
// its own.  What Node writes to stdout and stderr goes to Android's log under "TiviBroHelper".
#include <jni.h>
#include <string>
#include <vector>
#include <cstring>
#include <cstdlib>
#include <unistd.h>
#include <pthread.h>
#include <android/log.h>
#include "node.h"

static int pipes[2][2];

// One of Node's output pipes, line by line into Android's log (a thread for each).
static void *pump(void *arg) {
    int which = (int)(intptr_t)arg;
    char buf[2048];
    ssize_t n;
    while ((n = read(pipes[which][0], buf, sizeof(buf) - 1)) > 0) {
        buf[n] = 0;
        __android_log_write(which ? ANDROID_LOG_WARN : ANDROID_LOG_INFO, "TiviBroHelper", buf);
    }
    return nullptr;
}

// stdout and stderr into Android's log: Node's own console.log and the helper's crash text land there.
static void logOutput() {
    setvbuf(stdout, nullptr, _IOLBF, 0);
    setvbuf(stderr, nullptr, _IONBF, 0);
    for (int i = 0; i < 2; i++) {
        if (pipe(pipes[i]) != 0) return;
        dup2(pipes[i][1], i ? STDERR_FILENO : STDOUT_FILENO);
        pthread_t t;
        if (pthread_create(&t, nullptr, pump, (void *)(intptr_t)i) == 0) pthread_detach(t);
    }
}

/* NodeRunner.start(args): node::Start with these arguments ("node", the script, ...).  Node wants them in one
   block of memory, each ending in a zero, as a real command line has them.  Returns Node's exit code. */
extern "C" JNIEXPORT jint JNICALL
Java_app_tivibro_tv_NodeRunner_start(JNIEnv *env, jclass, jobjectArray args) {
    jsize argc = env->GetArrayLength(args);
    std::vector<std::string> parts;
    size_t size = 0;
    for (jsize i = 0; i < argc; i++) {
        auto s = (jstring)env->GetObjectArrayElement(args, i);
        const char *c = env->GetStringUTFChars(s, nullptr);
        parts.emplace_back(c);
        size += parts.back().size() + 1;
        env->ReleaseStringUTFChars(s, c);
        env->DeleteLocalRef(s);
    }
    char *block = (char *)calloc(size, 1);
    std::vector<char *> argv;
    char *at = block;
    for (auto &p : parts) {
        memcpy(at, p.c_str(), p.size());
        argv.push_back(at);
        at += p.size() + 1;
    }
    logOutput();
    return node::Start((int)argv.size(), argv.data());
}
