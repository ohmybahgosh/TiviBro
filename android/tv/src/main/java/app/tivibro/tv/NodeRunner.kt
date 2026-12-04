package app.tivibro.tv

/** Node, built into the app (nodejs-mobile's libnode.so), started through the C++ glue (src/main/cpp). */
object NodeRunner {
    init {
        System.loadLibrary("node")
        System.loadLibrary("tivibro_node")
    }

    /** Runs Node with these arguments ("node", the script, ...) until it ends; Node's exit code.  Once per process. */
    @JvmStatic external fun start(args: Array<String>): Int
}
